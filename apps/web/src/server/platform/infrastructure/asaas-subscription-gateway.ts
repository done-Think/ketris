import type { z } from 'zod'

import type {
  CreatedMonthlySubscription,
  NewMonthlySubscription,
  SubscriptionCardCheckout,
  SubscriptionGateway,
  SubscriptionPayer,
  SubscriptionPix,
} from '../application/ports/subscription-gateway.port'
import { PaymentGatewayError } from '../domain/errors'
import {
  asaasCustomerListSchema,
  asaasPixQrCodeSchema,
  asaasResourceSchema,
  asaasSubscriptionListSchema,
  asaasSubscriptionPaymentListSchema,
} from '../schemas/asaas-response.schema'
import type { AsaasConfig } from '../types/asaas'
import type { SubscriptionPaymentMethod } from '../types/tenant-subscription'

const OPEN_PAYMENT_STATUSES: ReadonlySet<string> = new Set(['PENDING', 'OVERDUE'])

export class AsaasSubscriptionGateway implements SubscriptionGateway {
  constructor(
    private readonly config: () => AsaasConfig,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async createMonthlySubscription(
    input: NewMonthlySubscription,
  ): Promise<CreatedMonthlySubscription> {
    const customerId = await this.customerId(input.payer)
    const existing = await this.activeSubscriptionOf(customerId, input.tenantId)
    if (existing) {
      await this.changePaymentMethod(existing, input.paymentMethod)
      return { customerId, subscriptionId: existing }
    }
    const subscription = await this.request('/v3/subscriptions', asaasResourceSchema, {
      method: 'POST',
      body: {
        customer: customerId,
        billingType: input.paymentMethod,
        cycle: 'MONTHLY',
        value: input.value,
        nextDueDate: input.firstDueDate,
        description: input.description,
        externalReference: input.tenantId,
      },
    })
    return { customerId, subscriptionId: subscription.id }
  }

  async changePaymentMethod(
    subscriptionId: string,
    paymentMethod: SubscriptionPaymentMethod,
  ): Promise<void> {
    await this.request(
      `/v3/subscriptions/${encodeURIComponent(subscriptionId)}`,
      asaasResourceSchema,
      { method: 'PUT', body: { billingType: paymentMethod, updatePendingPayments: true } },
    )
  }

  async findOpenCardCheckout(subscriptionId: string): Promise<SubscriptionCardCheckout | null> {
    const payment = await this.oldestOpenPayment(subscriptionId)
    if (!payment) return null
    return {
      paymentId: payment.id,
      value: payment.value,
      dueDate: payment.dueDate,
      url: payment.invoiceUrl,
    }
  }

  async findOpenPix(subscriptionId: string): Promise<SubscriptionPix | null> {
    const payment = await this.oldestOpenPayment(subscriptionId)
    if (!payment) return null
    const qrCode = await this.request(
      `/v3/payments/${encodeURIComponent(payment.id)}/pixQrCode`,
      asaasPixQrCodeSchema,
    )
    return { paymentId: payment.id, value: payment.value, dueDate: payment.dueDate, ...qrCode }
  }

  private async oldestOpenPayment(subscriptionId: string) {
    const payments = await this.request(
      `/v3/subscriptions/${encodeURIComponent(subscriptionId)}/payments`,
      asaasSubscriptionPaymentListSchema,
    )
    const [payment] = payments.data
      .filter((candidate) => OPEN_PAYMENT_STATUSES.has(candidate.status))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    return payment ?? null
  }

  private async activeSubscriptionOf(customerId: string, tenantId: string) {
    const subscriptions = await this.request(
      `/v3/subscriptions?customer=${encodeURIComponent(customerId)}`,
      asaasSubscriptionListSchema,
    )
    return (
      subscriptions.data.find(
        (subscription) =>
          subscription.status === 'ACTIVE' && subscription.externalReference === tenantId,
      )?.id ?? null
    )
  }

  private async customerId(payer: SubscriptionPayer): Promise<string> {
    const found = await this.request(
      `/v3/customers?cpfCnpj=${encodeURIComponent(payer.cpfCnpj)}`,
      asaasCustomerListSchema,
    )
    const existing = found.data[0]
    if (existing) return existing.id
    const created = await this.request('/v3/customers', asaasResourceSchema, {
      method: 'POST',
      body: { name: payer.name, email: payer.email, cpfCnpj: payer.cpfCnpj },
    })
    return created.id
  }

  private async request<T>(
    path: string,
    schema: z.ZodType<T>,
    options: { method?: 'GET' | 'POST' | 'PUT'; body?: Record<string, unknown> } = {},
  ): Promise<T> {
    const { apiUrl, apiKey } = this.config()
    let response: Response
    try {
      response = await this.fetcher(`${apiUrl}${path}`, {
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
    if (!response.ok) throw new PaymentGatewayError({ status: response.status, path })
    const parsed = schema.safeParse(await response.json().catch(() => null))
    if (!parsed.success) throw new PaymentGatewayError(parsed.error)
    return parsed.data
  }
}
