import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

  describe('polling of a pending payment', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
        accessPlan: { ...apiTrialSubscription, pendingPaymentId: 'pay_1' },
      })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('dashboard widgets do not poll while a charge is pending', async () => {
      const { result } = renderHook(() => useTenantAccessPlan(true), { wrapper: TestProviders })
      await waitFor(() => expect(result.current.data?.pendingPaymentId).toBe('pay_1'))

      await vi.advanceTimersByTimeAsync(16_000)

      expect(dashboardService.getTenantSubscription).toHaveBeenCalledOnce()
    })

    it('the open payment dialog polls every 5 seconds while a charge is pending', async () => {
      const { result } = renderHook(() => useTenantAccessPlan(true, { pollPendingPayment: true }), {
        wrapper: TestProviders,
      })
      await waitFor(() => expect(result.current.data?.pendingPaymentId).toBe('pay_1'))

      await vi.advanceTimersByTimeAsync(5_100)

      expect(dashboardService.getTenantSubscription).toHaveBeenCalledTimes(2)
    })

    it('the open payment dialog does not poll without a pending charge', async () => {
      vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
        accessPlan: apiTrialSubscription,
      })
      const { result } = renderHook(() => useTenantAccessPlan(true, { pollPendingPayment: true }), {
        wrapper: TestProviders,
      })
      await waitFor(() => expect(result.current.data).toBeDefined())

      await vi.advanceTimersByTimeAsync(16_000)

      expect(dashboardService.getTenantSubscription).toHaveBeenCalledOnce()
    })
  })
})
