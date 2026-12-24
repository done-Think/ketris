import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useTenantAccess } from '../../hooks/use-tenant-access'
import { dashboardService } from '../../services/dashboard-service'
import { apiExpiredTrialAccess } from '../fixtures/dashboard'
import { TestProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1', user: { id: 'owner-1' } } }),
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getTenantAccess: vi.fn() },
}))

describe('useTenantAccess', () => {
  beforeEach(() => {
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: apiExpiredTrialAccess })
  })

  it('does not request access when disabled', () => {
    const { result } = renderHook(() => useTenantAccess(false), { wrapper: TestProviders })

    expect(dashboardService.getTenantAccess).not.toHaveBeenCalled()
    expect(result.current.data).toBeUndefined()
  })

  it('returns only the access from the response', async () => {
    const { result } = renderHook(() => useTenantAccess(true), { wrapper: TestProviders })

    await waitFor(() => expect(result.current.data).toEqual(apiExpiredTrialAccess))
  })
})
