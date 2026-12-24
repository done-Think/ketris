import type { z } from 'zod'

import type {
  AccessBillingType,
  AccessPaymentCheckout,
  AccessPaymentGateway,
  AccessPaymentPix,
  AccessPaymentState,
  AccessPaymentStatus,
  CreatedAccessPayment,
  NewAccessPayment,
} from '../application/ports/access-payment-gateway.port'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import type { AccessPayer } from '../application/ports/tenant-access-payment-repository.port'
import { AccessPaymentChangedError, PaymentGatewayError } from '../domain/errors'
import { ACCESS_PAYMENT_DESCRIPTION, gatewayPaymentDate } from '../domain/tenant-access-payment'
import {
  asaasCustomerListSchema,
  asaasPaymentSchema,
  asaasPixQrCodeSchema,
  asaasResourceSchema,
} from '../schemas/asaas-response.schema'
import type { AsaasConfig, AsaasRequestOptions } from '../types/asaas'

const PAYMENT_STATES: Record<string, AccessPaymentState> = {
  PENDING: 'OPEN',
  RECEIVED: 'PAID',
  CONFIRMED: 'PAID',
  RECEIVED_IN_CASH: 'PAID',
  AWAITING_RISK_ANALYSIS: 'IN_ANALYSIS',
}

const CLOSED_PAYMENT: AccessPaymentStatus = { state: 'CLOSED', paidAt: null, paymentMethod: null }

export class AsaasAccessPaymentGateway implements AccessPaymentGateway {
  constructor(
    private readonly config: () => AsaasConfig,
    private readonly failures: FailureReporter,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async findOrCreateCustomer(
    payer: AccessPayer,
    knownCustomerId: string | null = null,
  ): Promise<string> {
    if (knownCustomerId) return this.disableNotifications(knownCustomerId)
    if (!payer.cpfCnpj)
      throw new PaymentGatewayError({ reason: 'The payer has no CPF or CNPJ to create a charge.' })
    const found = await this.request(
      `/v3/customers?cpfCnpj=${encodeURIComponent(payer.cpfCnpj)}`,
      asaasCustomerListSchema,
    )
    const existing = found.data[0]
    if (existing) return this.disableNotifications(existing.id)
    const created = await this.request('/v3/customers', asaasResourceSchema, {
      method: 'POST',
      body: {
        name: payer.name,
        email: payer.email,
        cpfCnpj: payer.cpfCnpj,
        notificationDisabled: true,
      },
    })
    return created.id
  }

  async createPayment(input: NewAccessPayment): Promise<CreatedAccessPayment> {
    const payment = await this.request('/v3/payments', asaasPaymentSchema, {
      method: 'POST',
      body: {
        customer: input.customerId,
        billingType: 'PIX',
        value: input.value,
        dueDate: input.dueDate,
        description: ACCESS_PAYMENT_DESCRIPTION,
        externalReference: input.tenantId,
      },
    })
    return this.toCheckout(payment)
  }

  async paymentState(paymentId: string): Promise<AccessPaymentStatus> {
    const response = await this.send(this.paymentPath(paymentId))
    if (response.status === 404) return CLOSED_PAYMENT
    const payment = await this.parse(response, asaasPaymentSchema)
    if (payment.deleted) return CLOSED_PAYMENT
    return {
      state: PAYMENT_STATES[payment.status] ?? 'CLOSED',
      paidAt: gatewayPaymentDate(payment),
      paymentMethod: payment.billingType ?? null,
    }
  }

  async switchToPix(paymentId: string): Promise<AccessPaymentPix> {
    const payment = await this.withBillingType(paymentId, 'PIX')
    const qrCode = await this.request(
      `${this.paymentPath(paymentId)}/pixQrCode`,
      asaasPixQrCodeSchema,
    )
    return { paymentId: payment.id, value: payment.value, dueDate: payment.dueDate, ...qrCode }
  }

  async setBillingType(
    paymentId: string,
    billingType: AccessBillingType,
  ): Promise<AccessPaymentCheckout> {
    return this.toCheckout(await this.withBillingType(paymentId, billingType))
  }

  async cancelPayment(paymentId: string): Promise<void> {
    const response = await this.send(this.paymentPath(paymentId), { method: 'DELETE' })
    if (response.status === 404) return
    await this.parse(response, asaasResourceSchema)
  }

  private async withBillingType(
    paymentId: string,
    billingType: AccessBillingType,
  ): Promise<z.infer<typeof asaasPaymentSchema>> {
    const payment = await this.pendingPayment(this.paymentPath(paymentId))
    if (payment.deleted || payment.status !== 'PENDING') throw new AccessPaymentChangedError()
    if (payment.billingType === billingType) return payment
    return this.pendingPayment(this.paymentPath(paymentId), {
      method: 'PUT',
      body: { billingType, value: payment.value, dueDate: payment.dueDate },
    })
  }

  private async pendingPayment(
    path: string,
    options: AsaasRequestOptions = {},
  ): Promise<z.infer<typeof asaasPaymentSchema>> {
    const response = await this.send(path, options)
    if (response.status === 404) throw new AccessPaymentChangedError()
    return this.parse(response, asaasPaymentSchema)
  }

  private async disableNotifications(customerId: string): Promise<string> {
    try {
      await this.request(`/v3/customers/${encodeURIComponent(customerId)}`, asaasResourceSchema, {
        method: 'PUT',
        body: { notificationDisabled: true },
      })
    } catch (error) {
      this.failures.report({
        module: 'platform',
        operation: 'asaas_disable_notifications',
        level: 'warning',
        error,
      })
    }
    return customerId
  }

  private paymentPath(paymentId: string) {
    return `/v3/payments/${encodeURIComponent(paymentId)}`
  }

  private toCheckout(payment: z.infer<typeof asaasPaymentSchema>): AccessPaymentCheckout {
    return {
      paymentId: payment.id,
      value: payment.value,
      dueDate: payment.dueDate,
      url: payment.invoiceUrl,
    }
  }

  private async request<T>(
    path: string,
    schema: z.ZodType<T>,
    options: AsaasRequestOptions = {},
  ): Promise<T> {
    return this.parse(await this.send(path, options), schema)
  }

  private async send(path: string, options: AsaasRequestOptions = {}): Promise<Response> {
    const { apiUrl, apiKey } = this.config()
    try {
      return await this.fetcher(`${apiUrl}${path}`, {
        method: options.method ?? 'GET',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ketris',
          access_token: apiKey,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        cache: 'no-store',
      })
    } catch (error) {
      throw new PaymentGatewayError(error)
    }
  }

  private async parse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
    if (!response.ok)
      throw new PaymentGatewayError({ status: response.status, url: response.url.split('?')[0] })
    const parsed = schema.safeParse(await response.json().catch(() => null))
    if (!parsed.success) throw new PaymentGatewayError(parsed.error)
    return parsed.data
  }
}
