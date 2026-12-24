import { describe, expect, it, vi } from 'vitest'

import { StartAccessPaymentUseCase } from '../../../application/use-cases/start-access-payment.use-case'
import {
  AccessPaymentChangedError,
  AccessPaymentInAnalysisError,
  PaymentGatewayError,
  PaymentGatewayUnavailableError,
  SubscriptionBillingExemptError,
  SubscriptionPayerIncompleteError,
  TenantNotFoundError,
} from '../../../domain/errors'
import type { PlatformTenant } from '../../../types/platform-tenant'
import {
  accessCheckout,
  accessPayer,
  accessPaymentStatus,
  accessPix,
  accessTenant,
  createAccessGateway,
  createAccessPayments,
  createPlans,
  createTenants,
  pendingAccessPayment,
} from '../../fixtures/tenant-access-plan'

const owner = { actorTenantId: 't1', actorRole: 'OWNER' as const, paymentMethod: 'PIX' as const }
const ownerWithCard = { ...owner, paymentMethod: 'CREDIT_CARD' as const }
const agent = { ...owner, actorRole: 'AGENT' as const }
const now = () => new Date('2026-12-18T01:00:00.000Z')

describe('StartAccessPaymentUseCase', () => {
  function startUseCase({
    tenant = accessTenant() as PlatformTenant | null,
    payments = createAccessPayments(),
    gateway = createAccessGateway(),
    paymentAvailable = true,
  } = {}) {
    return {
      payments,
      gateway,
      useCase: new StartAccessPaymentUseCase(
        createTenants(tenant),
        createPlans(),
        payments,
        gateway,
        () => paymentAvailable,
        now,
      ),
    }
  }

  it('creates a charge and returns the Pix', async () => {
    const { useCase, gateway, payments } = startUseCase()

    const result = await useCase.execute(owner)

    expect(gateway.findOrCreateCustomer).toHaveBeenCalledWith(accessPayer, null)
    expect(gateway.createPayment).toHaveBeenCalledWith({
      customerId: 'cus_1',
      value: 99.99,
      dueDate: '2026-12-17',
      tenantId: 't1',
    })
    expect(payments.create).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_1',
      tenantId: 't1',
      gatewayCustomerId: 'cus_1',
      value: 99.99,
      dueDate: new Date('2026-12-17T00:00:00.000Z'),
    })
    expect(gateway.switchToPix).toHaveBeenCalledWith('pay_1')
    expect(gateway.setBillingType).not.toHaveBeenCalled()
    expect(result).toEqual({ pix: accessPix, cardCheckout: null })
  })

  it('changes the same charge to card and returns the checkout url', async () => {
    const { useCase, gateway } = startUseCase()

    const result = await useCase.execute(ownerWithCard)

    expect(gateway.setBillingType).toHaveBeenCalledWith('pay_1', 'CREDIT_CARD')
    expect(gateway.createPayment).toHaveBeenCalledTimes(1)
    expect(gateway.switchToPix).not.toHaveBeenCalled()
    expect(result).toEqual({ pix: null, cardCheckout: accessCheckout })
  })

  it('switches the pending charge to Pix when the owner picks Pix', async () => {
    const { useCase, gateway } = startUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_7' })),
      }),
    })

    const result = await useCase.execute(owner)

    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(gateway.switchToPix).toHaveBeenCalledTimes(1)
    expect(gateway.switchToPix).toHaveBeenCalledWith('pay_7')
    expect(gateway.setBillingType).not.toHaveBeenCalled()
    expect(result).toEqual({ pix: accessPix, cardCheckout: null })
  })

  it('reuses the stored customer of the tenant', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({ findCustomerId: vi.fn().mockResolvedValue('cus_9') }),
      gateway: createAccessGateway({ findOrCreateCustomer: vi.fn().mockResolvedValue('cus_9') }),
    })

    await useCase.execute(owner)

    expect(gateway.findOrCreateCustomer).toHaveBeenCalledWith(accessPayer, 'cus_9')
    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cus_9' }),
    )
    expect(payments.create).toHaveBeenCalledWith(
      expect.objectContaining({ gatewayCustomerId: 'cus_9' }),
    )
  })

  it('reuses the pending charge', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_7' })),
      }),
    })

    const result = await useCase.execute(ownerWithCard)

    expect(gateway.paymentState).toHaveBeenCalledWith('pay_7')
    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(gateway.cancelPayment).not.toHaveBeenCalled()
    expect(payments.create).not.toHaveBeenCalled()
    expect(gateway.setBillingType).toHaveBeenCalledWith('pay_7', 'CREDIT_CARD')
    expect(result).toEqual({ pix: null, cardCheckout: accessCheckout })
  })

  it('reuses the charge scheduled by the monthly run', async () => {
    const scheduled = pendingAccessPayment({
      gatewayPaymentId: 'pay_scheduled',
      dueDate: new Date('2026-12-20T00:00:00.000Z'),
    })
    const { useCase, gateway } = startUseCase({
      payments: createAccessPayments({ findPending: vi.fn().mockResolvedValue(scheduled) }),
    })

    await useCase.execute(owner)

    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(gateway.switchToPix).toHaveBeenCalledWith('pay_scheduled')
  })

  it('returns the pending charge when another request created it first', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_winner' })),
        create: vi.fn().mockResolvedValue('ALREADY_PENDING'),
      }),
      gateway: createAccessGateway({
        createPayment: vi.fn().mockResolvedValue({ ...accessCheckout, paymentId: 'pay_new' }),
      }),
    })

    const result = await useCase.execute(owner)

    expect(payments.create).toHaveBeenCalledWith(
      expect.objectContaining({ gatewayPaymentId: 'pay_new' }),
    )
    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_new')
    expect(payments.findPending).toHaveBeenCalledTimes(2)
    expect(gateway.switchToPix).toHaveBeenCalledWith('pay_winner')
    expect(gateway.switchToPix).not.toHaveBeenCalledWith('pay_new')
    expect(result).toEqual({ pix: accessPix, cardCheckout: null })
  })

  it('asks to try again when the other pending charge is already gone', async () => {
    const { useCase, gateway } = startUseCase({
      payments: createAccessPayments({ create: vi.fn().mockResolvedValue('ALREADY_PENDING') }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(AccessPaymentChangedError)
    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_1')
    expect(gateway.switchToPix).not.toHaveBeenCalled()
  })

  it('replaces the pending charge when the price changed', async () => {
    const calls: string[] = []
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi
          .fn()
          .mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_old', value: 79.99 })),
        cancel: vi.fn(async () => {
          calls.push('cancel')
        }),
      }),
      gateway: createAccessGateway({
        cancelPayment: vi.fn(async () => {
          calls.push('cancelPayment')
        }),
        createPayment: vi.fn(async () => {
          calls.push('createPayment')
          return accessCheckout
        }),
      }),
    })

    await useCase.execute(owner)

    expect(gateway.paymentState).toHaveBeenCalledWith('pay_old')
    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_old')
    expect(payments.cancel).toHaveBeenCalledWith('pay_old')
    expect(calls).toEqual(['cancelPayment', 'cancel', 'createPayment'])
    expect(gateway.createPayment).toHaveBeenCalledWith(expect.objectContaining({ value: 99.99 }))
  })

  it('replaces a pending charge that is no longer open', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi
          .fn()
          .mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_old' })),
      }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue(accessPaymentStatus('CLOSED')),
      }),
    })

    await useCase.execute(owner)

    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_old')
    expect(payments.cancel).toHaveBeenCalledWith('pay_old')
    expect(gateway.createPayment).toHaveBeenCalled()
  })

  it('marks the pending charge paid when Asaas already received it', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_7' })),
      }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue(accessPaymentStatus('PAID')),
      }),
    })

    const result = await useCase.execute(owner)

    expect(payments.markPaid).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_7',
      paidAt: now(),
      paymentMethod: null,
    })
    expect(gateway.cancelPayment).not.toHaveBeenCalled()
    expect(payments.cancel).not.toHaveBeenCalled()
    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(gateway.switchToPix).not.toHaveBeenCalled()
    expect(result).toEqual({ pix: null, cardCheckout: null })
  })

  it('uses the Asaas payment date when the charge is already paid', async () => {
    const { useCase, payments } = startUseCase({
      tenant: accessTenant({ status: 'ACTIVE', accessUntil: new Date('2027-03-10T00:00:00.000Z') }),
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_7' })),
      }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue({
          state: 'PAID',
          paidAt: new Date('2027-03-08T12:00:00.000Z'),
          paymentMethod: 'PIX',
        }),
      }),
    })

    await useCase.execute(owner)

    expect(payments.markPaid).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_7',
      paidAt: new Date('2027-03-08T12:00:00.000Z'),
      paymentMethod: 'PIX',
    })
  })

  it('does not cancel a charge in risk analysis', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment({ gatewayPaymentId: 'pay_7' })),
      }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue(accessPaymentStatus('IN_ANALYSIS')),
      }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(AccessPaymentInAnalysisError)
    expect(gateway.cancelPayment).not.toHaveBeenCalled()
    expect(payments.cancel).not.toHaveBeenCalled()
    expect(payments.markPaid).not.toHaveBeenCalled()
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it('keeps the pending charge when the gateway cannot check it', async () => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment()),
      }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockRejectedValue(new PaymentGatewayError()),
      }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(PaymentGatewayError)
    expect(gateway.cancelPayment).not.toHaveBeenCalled()
    expect(payments.cancel).not.toHaveBeenCalled()
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it('keeps the local charge pending when the gateway refuses to cancel it', async () => {
    const { useCase, payments, gateway } = startUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment()),
      }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue(accessPaymentStatus('CLOSED')),
        cancelPayment: vi.fn().mockRejectedValue(new PaymentGatewayError()),
      }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(PaymentGatewayError)
    expect(payments.cancel).not.toHaveBeenCalled()
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it('rejects exempt accounts', async () => {
    const { useCase, gateway } = startUseCase({ tenant: accessTenant({ billingExempt: true }) })

    await expect(useCase.execute(owner)).rejects.toThrow(SubscriptionBillingExemptError)
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it('rejects when payments are unavailable', async () => {
    const { useCase, gateway } = startUseCase({ paymentAvailable: false })

    await expect(useCase.execute(owner)).rejects.toThrow(PaymentGatewayUnavailableError)
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it('allows paying while access is still valid', async () => {
    const { useCase, gateway } = startUseCase({
      tenant: accessTenant({
        status: 'ACTIVE',
        accessUntil: new Date('2027-01-10T00:00:00.000Z'),
      }),
    })

    const result = await useCase.execute(owner)

    expect(gateway.createPayment).toHaveBeenCalled()
    expect(result).toEqual({ pix: accessPix, cardCheckout: null })
  })

  it('rejects an unknown tenant', async () => {
    const { useCase } = startUseCase({ tenant: null })

    await expect(useCase.execute(owner)).rejects.toThrow(TenantNotFoundError)
  })

  it('rejects when the owner is missing', async () => {
    const { useCase, gateway } = startUseCase({
      payments: createAccessPayments({ findPayer: vi.fn().mockResolvedValue(null) }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(TenantNotFoundError)
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it.each([
    { ...accessPayer, email: null },
    { ...accessPayer, cpfCnpj: null },
  ])('asks for the payer data before calling the gateway (%o)', async (payer) => {
    const { useCase, gateway, payments } = startUseCase({
      payments: createAccessPayments({ findPayer: vi.fn().mockResolvedValue(payer) }),
    })

    await expect(useCase.execute(owner)).rejects.toThrow(SubscriptionPayerIncompleteError)
    expect(gateway.findOrCreateCustomer).not.toHaveBeenCalled()
    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(payments.create).not.toHaveBeenCalled()
  })

  it('lets only the account owner pay', async () => {
    const { useCase, gateway } = startUseCase()

    await expect(useCase.execute(agent)).rejects.toThrow('Só o dono da conta')
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })
})
