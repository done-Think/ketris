import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Mailer } from '@server/shared/email/mailer.port'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import type { AccessChargeCandidate } from '../../../application/ports/tenant-access-payment-repository.port'
import { RunAccessBillingUseCase } from '../../../application/use-cases/run-access-billing.use-case'
import {
  accessCheckout,
  accessPayer,
  accessPaymentStatus,
  createAccessGateway,
  createAccessPayments,
  createPlans,
  pendingAccessPayment,
} from '../../fixtures/tenant-access-plan'

const day = (value: string) => new Date(`${value}T00:00:00.000Z`)
const now = () => new Date('2027-04-05T12:00:00.000Z')

function candidate(overrides: Partial<AccessChargeCandidate> = {}): AccessChargeCandidate {
  return {
    id: 't1',
    slug: 'conta-a',
    accountType: 'BROKER',
    status: 'ACTIVE',
    accessUntil: day('2027-04-10'),
    trialEndsAt: null,
    billingExempt: false,
    ...overrides,
  }
}

describe('RunAccessBillingUseCase', () => {
  beforeEach(() => {
    vi.stubEnv('NEXTAUTH_URL', 'https://app.ketris.test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  function runUseCase({
    candidates = [candidate()],
    payments = createAccessPayments(),
    gateway = createAccessGateway(),
    mailer = { send: vi.fn().mockResolvedValue(undefined) } as Mailer,
    paymentAvailable = true,
  } = {}) {
    vi.mocked(payments.findChargeCandidates).mockResolvedValue(candidates)
    const failures: FailureReporter = { report: vi.fn() }
    const plans = createPlans()
    return {
      payments,
      gateway,
      mailer,
      failures,
      plans,
      useCase: new RunAccessBillingUseCase(
        plans,
        payments,
        gateway,
        mailer,
        failures,
        () => paymentAvailable,
        now,
      ),
    }
  }

  it('creates one charge and sends one email 5 days before the due date', async () => {
    const { useCase, payments, gateway, mailer } = runUseCase()

    const result = await useCase.execute()

    expect(gateway.createPayment).toHaveBeenCalledTimes(1)
    expect(gateway.createPayment).toHaveBeenCalledWith({
      customerId: 'cus_1',
      value: 99.99,
      dueDate: '2027-04-10',
      tenantId: 't1',
    })
    expect(payments.create).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_1',
      tenantId: 't1',
      gatewayCustomerId: 'cus_1',
      value: 99.99,
      dueDate: day('2027-04-10'),
    })
    expect(mailer.send).toHaveBeenCalledTimes(1)
    const email = vi.mocked(mailer.send).mock.calls[0][0]
    expect(email.to).toBe('dono@conta-a.com')
    expect(email.subject).toContain('10/04/2027')
    expect(email.html).not.toContain(accessCheckout.url)
    expect(email.html).toContain('href="https://app.ketris.test/pt/dashboard/plan"')
    expect(result).toEqual({ chargesCreated: 1, chargesCanceled: 0, emailsSent: 1 })
  })

  it('charges a trial tenant and sends the email on the trial end day', async () => {
    const { useCase, gateway, mailer } = runUseCase({
      candidates: [
        candidate({
          status: 'TRIAL',
          accessUntil: null,
          trialEndsAt: new Date('2027-04-05T15:00:00.000Z'),
        }),
      ],
    })

    await useCase.execute()

    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ dueDate: '2027-04-05' }),
    )
    expect(mailer.send).toHaveBeenCalledTimes(1)
  })

  it('does not charge a trial tenant before the trial end day', async () => {
    const { useCase, gateway, mailer } = runUseCase({
      candidates: [
        candidate({
          status: 'TRIAL',
          accessUntil: null,
          trialEndsAt: new Date('2027-04-06T15:00:00.000Z'),
        }),
      ],
    })

    await useCase.execute()

    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(mailer.send).not.toHaveBeenCalled()
  })

  it('sends the email in the owner locale', async () => {
    const { useCase, mailer } = runUseCase({
      payments: createAccessPayments({
        findPayer: vi.fn().mockResolvedValue({ ...accessPayer, locale: 'en-US' }),
      }),
    })

    await useCase.execute()

    const email = vi.mocked(mailer.send).mock.calls[0][0]
    expect(email.subject).toContain('Your plan')
    expect(email.html).toContain('href="https://app.ketris.test/en/dashboard/plan"')
  })

  it('sends the email in pt-BR when the owner locale is not supported', async () => {
    const { useCase, mailer } = runUseCase({
      payments: createAccessPayments({
        findPayer: vi.fn().mockResolvedValue({ ...accessPayer, locale: 'fr-FR' }),
      }),
    })

    await useCase.execute()

    const email = vi.mocked(mailer.send).mock.calls[0][0]
    expect(email.subject).toContain('Seu plano')
    expect(email.html).toContain('href="https://app.ketris.test/pt/dashboard/plan"')
  })

  it('does not charge 6 days before or after the due date', async () => {
    const { useCase, gateway, mailer } = runUseCase({
      candidates: [
        candidate({ id: 'early', accessUntil: day('2027-04-11') }),
        candidate({ id: 'late', accessUntil: day('2027-04-04') }),
      ],
    })

    expect(await useCase.execute()).toEqual({
      chargesCreated: 0,
      chargesCanceled: 0,
      emailsSent: 0,
    })
    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(mailer.send).not.toHaveBeenCalled()
  })

  it('does not create a second charge when one is pending', async () => {
    const { useCase, gateway, mailer } = runUseCase({
      payments: createAccessPayments({
        findPending: vi.fn().mockResolvedValue(pendingAccessPayment()),
      }),
    })

    const result = await useCase.execute()

    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(mailer.send).not.toHaveBeenCalled()
    expect(result.chargesCreated).toBe(0)
  })

  it('does not send an email when a concurrent run created the charge first', async () => {
    const { useCase, gateway, mailer } = runUseCase({
      payments: createAccessPayments({ create: vi.fn().mockResolvedValue('ALREADY_PENDING') }),
    })

    const result = await useCase.execute()

    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_1')
    expect(mailer.send).not.toHaveBeenCalled()
    expect(result).toEqual({ chargesCreated: 0, chargesCanceled: 0, emailsSent: 0 })
  })

  it('cancels an unpaid charge the day after the due date', async () => {
    const expired = pendingAccessPayment({
      gatewayPaymentId: 'pay_old',
      dueDate: day('2027-04-04'),
    })
    const { useCase, payments, gateway } = runUseCase({
      candidates: [],
      payments: createAccessPayments({ findExpiredPending: vi.fn().mockResolvedValue([expired]) }),
    })

    const result = await useCase.execute()

    expect(payments.findExpiredPending).toHaveBeenCalledWith(day('2027-04-05'))
    expect(gateway.paymentState).toHaveBeenCalledWith('pay_old')
    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_old')
    expect(payments.cancel).toHaveBeenCalledWith('pay_old')
    expect(result.chargesCanceled).toBe(1)
  })

  it('does not cancel a charge that Asaas already received', async () => {
    const expired = pendingAccessPayment({
      gatewayPaymentId: 'pay_paid',
      dueDate: day('2027-04-04'),
    })
    const paidAt = new Date('2027-04-04T12:00:00.000Z')
    const { useCase, payments, gateway } = runUseCase({
      candidates: [],
      payments: createAccessPayments({ findExpiredPending: vi.fn().mockResolvedValue([expired]) }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue({ state: 'PAID', paidAt, paymentMethod: 'PIX' }),
      }),
    })

    const result = await useCase.execute()

    expect(payments.markPaid).toHaveBeenCalledWith({
      gatewayPaymentId: 'pay_paid',
      paidAt,
      paymentMethod: 'PIX',
    })
    expect(gateway.cancelPayment).not.toHaveBeenCalled()
    expect(payments.cancel).not.toHaveBeenCalled()
    expect(result.chargesCanceled).toBe(0)
  })

  it('keeps a charge that Asaas is still analysing', async () => {
    const expired = pendingAccessPayment({ dueDate: day('2027-04-04') })
    const { useCase, payments, gateway } = runUseCase({
      candidates: [],
      payments: createAccessPayments({ findExpiredPending: vi.fn().mockResolvedValue([expired]) }),
      gateway: createAccessGateway({
        paymentState: vi.fn().mockResolvedValue(accessPaymentStatus('IN_ANALYSIS')),
      }),
    })

    await useCase.execute()

    expect(gateway.cancelPayment).not.toHaveBeenCalled()
    expect(payments.cancel).not.toHaveBeenCalled()
    expect(payments.markPaid).not.toHaveBeenCalled()
  })

  it('skips exempt and locatarios tenants', async () => {
    const { useCase, gateway } = runUseCase({
      candidates: [
        candidate({ id: 'exempt', billingExempt: true }),
        candidate({ id: 'renters', slug: 'locatarios' }),
      ],
    })

    await useCase.execute()

    expect(gateway.createPayment).not.toHaveBeenCalled()
  })

  it('skips a tenant whose owner has no document or email', async () => {
    const { useCase, gateway, mailer, failures } = runUseCase({
      payments: createAccessPayments({
        findPayer: vi.fn().mockResolvedValue({ name: 'Conta A', email: null, cpfCnpj: null }),
      }),
    })

    const result = await useCase.execute()

    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(mailer.send).not.toHaveBeenCalled()
    expect(failures.report).not.toHaveBeenCalled()
    expect(result.chargesCreated).toBe(0)
  })

  it('skips a tenant without an active owner silently', async () => {
    const { useCase, gateway, mailer, failures } = runUseCase({
      payments: createAccessPayments({ findPayer: vi.fn().mockResolvedValue(null) }),
    })

    const result = await useCase.execute()

    expect(gateway.createPayment).not.toHaveBeenCalled()
    expect(mailer.send).not.toHaveBeenCalled()
    expect(failures.report).not.toHaveBeenCalled()
    expect(result.chargesCreated).toBe(0)
  })

  it('a gateway error while closing an expired charge is reported and the next charge is still processed', async () => {
    const first = pendingAccessPayment({ gatewayPaymentId: 'pay_a', dueDate: day('2027-04-03') })
    const second = pendingAccessPayment({
      gatewayPaymentId: 'pay_b',
      tenantId: 't2',
      dueDate: day('2027-04-04'),
    })
    const { useCase, payments, gateway, failures } = runUseCase({
      candidates: [],
      payments: createAccessPayments({
        findExpiredPending: vi.fn().mockResolvedValue([first, second]),
      }),
      gateway: createAccessGateway({
        cancelPayment: vi
          .fn()
          .mockRejectedValueOnce(new Error('Asaas down'))
          .mockResolvedValue(undefined),
      }),
    })

    const result = await useCase.execute()

    expect(failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'platform', operation: 'close_access_charge' }),
    )
    expect(payments.cancel).not.toHaveBeenCalledWith('pay_a')
    expect(gateway.cancelPayment).toHaveBeenCalledWith('pay_b')
    expect(payments.cancel).toHaveBeenCalledWith('pay_b')
    expect(result.chargesCanceled).toBe(1)
  })

  it('does not issue internal invoices', () => {
    const { useCase } = runUseCase()
    expect(Object.keys(useCase)).not.toContain('subscriptions')
  })

  it('does not change tenant status', async () => {
    const expired = pendingAccessPayment({
      gatewayPaymentId: 'pay_old',
      dueDate: day('2027-04-04'),
    })
    const { useCase, payments } = runUseCase({
      payments: createAccessPayments({ findExpiredPending: vi.fn().mockResolvedValue([expired]) }),
    })

    await useCase.execute()

    expect(payments.markPaid).not.toHaveBeenCalled()
    const calledMethods = Object.entries(payments)
      .filter(([, method]) => vi.mocked(method).mock.calls.length > 0)
      .map(([name]) => name)
      .sort()
    expect(calledMethods).toEqual([
      'cancel',
      'create',
      'findChargeCandidates',
      'findCustomerId',
      'findExpiredPending',
      'findPayer',
      'findPending',
    ])
  })

  it('an email failure does not stop the run', async () => {
    const mailer = {
      send: vi.fn().mockRejectedValueOnce(new Error('SES down')).mockResolvedValue(undefined),
    } as Mailer
    const payments = createAccessPayments()
    vi.mocked(payments.create).mockResolvedValue('CREATED')
    const { useCase, failures } = runUseCase({
      mailer,
      payments,
      candidates: [candidate({ id: 't1' }), candidate({ id: 't2' })],
    })

    const result = await useCase.execute()

    expect(mailer.send).toHaveBeenCalledTimes(2)
    expect(failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'platform', operation: 'access_charge_email' }),
    )
    expect(result).toEqual({ chargesCreated: 2, chargesCanceled: 0, emailsSent: 1 })
  })

  it('one failing tenant does not stop the others', async () => {
    const gateway = createAccessGateway({
      createPayment: vi
        .fn()
        .mockRejectedValueOnce(new Error('Asaas down'))
        .mockResolvedValue(accessCheckout),
    })
    const { useCase, failures } = runUseCase({
      gateway,
      candidates: [candidate({ id: 't1' }), candidate({ id: 't2' })],
    })

    const result = await useCase.execute()

    expect(failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'platform', operation: 'create_access_charge' }),
    )
    expect(result.chargesCreated).toBe(1)
  })

  it('does nothing while the payment gateway is not available', async () => {
    const { useCase, payments, gateway } = runUseCase({ paymentAvailable: false })

    expect(await useCase.execute()).toEqual({
      chargesCreated: 0,
      chargesCanceled: 0,
      emailsSent: 0,
    })
    expect(payments.findChargeCandidates).not.toHaveBeenCalled()
    expect(gateway.createPayment).not.toHaveBeenCalled()
  })
})
