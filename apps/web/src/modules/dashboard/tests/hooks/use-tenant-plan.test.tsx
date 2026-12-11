import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useTenantPlan } from '../../hooks/use-tenant-plan'
import { dashboardService } from '../../services/dashboard-service'
import { apiTenantPlan } from '../fixtures/dashboard'
import { DashboardTestProviders } from '../fixtures/render'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1', user: { id: 'owner-1' } } }),
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getTenantPlan: vi.fn() },
}))

describe('useTenantPlan', () => {
  beforeEach(() => {
    vi.mocked(dashboardService.getTenantPlan).mockReset().mockResolvedValue({ plan: apiTenantPlan })
  })

  it('não pede o plano quando desabilitado', () => {
    const { result } = renderHook(() => useTenantPlan(false), { wrapper: DashboardTestProviders })

    expect(dashboardService.getTenantPlan).not.toHaveBeenCalled()
    expect(result.current.data).toBeUndefined()
  })

  it('devolve só o plano da resposta', async () => {
    const { result } = renderHook(() => useTenantPlan(true), { wrapper: DashboardTestProviders })

    await waitFor(() => expect(result.current.data).toEqual(apiTenantPlan))
  })
})
