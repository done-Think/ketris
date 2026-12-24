import { describe, expect, it } from 'vitest'

import { ListTenantPlanOptionsUseCase } from '../../../application/use-cases/list-tenant-plan-options.use-case'
import { createPlans, createTenants, subscriptionTenant } from '../../fixtures/tenant-subscription'

const owner = { actorTenantId: 't1', actorRole: 'OWNER' as const }
const agent = { actorTenantId: 't1', actorRole: 'AGENT' as const }

describe('ListTenantPlanOptionsUseCase', () => {
  it('lists the stored plans and marks the plan of the account type', async () => {
    const plans = await new ListTenantPlanOptionsUseCase(
      createTenants(subscriptionTenant('TRIAL', 'BROKER')),
      createPlans(),
    ).execute(owner)

    expect(plans).toEqual([
      expect.objectContaining({ accountType: 'INDIVIDUAL', monthlyPrice: 49.99, current: false }),
      expect.objectContaining({
        accountType: 'BROKER',
        usageUnit: 'PROPERTIES',
        monthlyPrice: 99.99,
        includedUnits: 10,
        extraUnitPrice: 9.99,
        current: true,
      }),
      expect.objectContaining({ accountType: 'AGENCY', usageUnit: 'BROKERS', current: false }),
    ])
  })

  it('shows the plans only to the account owner', async () => {
    await expect(
      new ListTenantPlanOptionsUseCase(createTenants(subscriptionTenant()), createPlans()).execute(
        agent,
      ),
    ).rejects.toMatchObject({ status: 403 })
  })
})
