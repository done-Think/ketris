import { QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useTenantPlan } from '../../hooks/use-tenant-plan'
import { dashboardService } from '../../services/dashboard-service'
import { apiTenantPlan } from '../fixtures/dashboard'
import { TestProviders } from '@/test/render'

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
    const { result } = renderHook(() => useTenantPlan(false), { wrapper: TestProviders })

    expect(dashboardService.getTenantPlan).not.toHaveBeenCalled()
    expect(result.current.data).toBeUndefined()
  })

  it('devolve só o plano da resposta', async () => {
    const { result } = renderHook(() => useTenantPlan(true), { wrapper: TestProviders })

    await waitFor(() => expect(result.current.data).toEqual(apiTenantPlan))
  })

  it('busca o uso de novo ao voltar para a tela, mesmo com o cache padrão de 1 minuto', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <TestProviders client={client}>{children}</TestProviders>
    )
    const first = renderHook(() => useTenantPlan(true), { wrapper })
    await waitFor(() => expect(first.result.current.data).toEqual(apiTenantPlan))
    first.unmount()

    renderHook(() => useTenantPlan(true), { wrapper })

    await waitFor(() => expect(dashboardService.getTenantPlan).toHaveBeenCalledTimes(2))
  })
})
