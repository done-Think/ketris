import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useTenantAccess } from '../../hooks/use-tenant-access'
import { useTenantAccessPlan } from '../../hooks/use-tenant-access-plan'
import { dashboardService } from '../../services/dashboard-service'
import { apiExpiredTrialAccess, apiTrialSubscription } from '../fixtures/dashboard'
import { TestProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1', user: { id: 'owner-1' } } }),
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getTenantAccess: vi.fn(), getTenantSubscription: vi.fn() },
}))

const renderBoth = () =>
  renderHook(() => ({ access: useTenantAccess(true), subscription: useTenantAccessPlan(true) }), {
    wrapper: TestProviders,
  })

describe('useTenantAccessPlan', () => {
  beforeEach(() => {
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: apiExpiredTrialAccess })
    vi.mocked(dashboardService.getTenantSubscription)
      .mockReset()
      .mockResolvedValue({ accessPlan: apiTrialSubscription })
  })

  it('reads the access again when the payment activates the account', async () => {
    const { result } = renderBoth()
    await waitFor(() => expect(result.current.access.data?.trialExpired).toBe(true))
    await waitFor(() => expect(result.current.subscription.data?.accessUntil).toBeNull())
    expect(dashboardService.getTenantAccess).toHaveBeenCalledOnce()

    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { ...apiExpiredTrialAccess, trialExpired: false },
    })
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10' },
    })
    await result.current.subscription.refetch()

    await waitFor(() => expect(result.current.access.data?.trialExpired).toBe(false))
  })
})
