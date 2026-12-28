import { describe, expect, it, vi } from 'vitest'

import { GetTenantAccessPlanUseCase } from '../../../application/use-cases/get-tenant-access-plan.use-case'
import { PlatformPlanNotFoundError, TenantNotFoundError } from '../../../domain/errors'
import type { PlatformTenant } from '../../../types/platform-tenant'
import {
  accessTenant,
  createAccessPayments,
  createPlans,
  createTenants,
  pendingAccessPayment,
  storedPlans,
} from '../../fixtures/tenant-access-plan'

const owner = { actorTenantId: 't1', actorRole: 'OWNER' as const }
const agent = { ...owner, actorRole: 'AGENT' as const }
const now = () => new Date('2026-12-18T01:00:00.000Z')

describe('GetTenantAccessPlanUseCase', () => {
  function getUseCase({
    tenant = accessTenant() as PlatformTenant | null,
    payments = createAccessPayments(),
    plans = createPlans(),
    paymentAvailable = true,
  } = {}) {
    return new GetTenantAccessPlanUseCase(
      createTenants(tenant),
      plans,
      payments,
      () => paymentAvailable,
      now,
    )
  }

  it('returns accessUntil and hasAccess', async () => {
    const accessUntil = new Date('2026-12-17T00:00:00.000Z')

    const plan = await getUseCase({
      tenant: accessTenant({ status: 'ACTIVE', accessUntil }),
    }).execute(owner)

    expect(plan).toEqual({
      accessUntil,
      hasAccess: true,
      billingExempt: false,
      monthlyPrice: 99.99,
      paymentAvailable: true,
      pendingPaymentId: null,
      pendingValue: null,
      pendingDueDate: null,
    })
  })

  it('hasAccess is false for an active tenant whose access expired', async () => {
    const plan = await getUseCase({
      tenant: accessTenant({
        status: 'ACTIVE',
        accessUntil: new Date('2026-12-16T00:00:00.000Z'),
      }),
    }).execute(owner)

    expect(plan.hasAccess).toBe(false)
  })

  it('hasAccess is true for an exempt tenant without a date', async () => {
    const plan = await getUseCase({
      tenant: accessTenant({ status: 'ACTIVE', billingExempt: true }),
    }).execute(owner)

    expect(plan).toMatchObject({ hasAccess: true, billingExempt: true, accessUntil: null })
  })

  it('returns the pending payment id, value and due date', async () => {
    const dueDate = new Date('2027-04-10T00:00:00.000Z')
    const payments = createAccessPayments({
      findPending: vi
        .fn()
        .mockResolvedValue(
          pendingAccessPayment({ gatewayPaymentId: 'pay_7', value: 99.9, dueDate }),
        ),
    })

    const plan = await getUseCase({ payments, paymentAvailable: false }).execute(owner)

    expect(payments.findPending).toHaveBeenCalledWith('t1')
    expect(plan).toMatchObject({
      pendingPaymentId: 'pay_7',
      pendingValue: 99.9,
      pendingDueDate: dueDate,
      paymentAvailable: false,
    })
  })

  it('rejects an unknown tenant', async () => {
    await expect(getUseCase({ tenant: null }).execute(owner)).rejects.toThrow(TenantNotFoundError)
  })

  it('rejects an account type without a plan', async () => {
    const plans = createPlans(storedPlans.filter((plan) => plan.accountType !== 'BROKER'))

    await expect(getUseCase({ plans }).execute(owner)).rejects.toThrow(PlatformPlanNotFoundError)
  })

  it('shows the plan only to the account owner', async () => {
    await expect(getUseCase().execute(agent)).rejects.toThrow('Só o dono da conta')
  })
})
