import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useTenantAccess } from '../../hooks/use-tenant-access'
import { useTenantSubscription } from '../../hooks/use-tenant-subscription'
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
  renderHook(() => ({ access: useTenantAccess(true), subscription: useTenantSubscription() }), {
    wrapper: TestProviders,
  })

describe('useTenantSubscription', () => {
  beforeEach(() => {
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: apiExpiredTrialAccess })
    vi.mocked(dashboardService.getTenantSubscription)
      .mockReset()
      .mockResolvedValue({ subscription: apiTrialSubscription })
  })

  it('reads the access again when the payment activates the account', async () => {
    const { result } = renderBoth()
    await waitFor(() => expect(result.current.access.data?.trialExpired).toBe(true))
    await waitFor(() => expect(result.current.subscription.data?.active).toBe(false))
    expect(dashboardService.getTenantAccess).toHaveBeenCalledOnce()

    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { ...apiExpiredTrialAccess, trialExpired: false },
    })
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      subscription: { ...apiTrialSubscription, active: true, status: 'ACTIVE' },
    })
    await result.current.subscription.refetch()

    await waitFor(() => expect(result.current.access.data?.trialExpired).toBe(false))
  })
})
