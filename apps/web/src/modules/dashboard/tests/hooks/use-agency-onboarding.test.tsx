import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { dashboardQueryKeys } from '../../config/dashboard-query-keys'
import { useAgencyOnboarding, useDismissAgencyOnboarding } from '../../hooks/use-agency-onboarding'
import { dashboardService } from '../../services/dashboard-service'
import { apiAgencyOnboarding } from '../fixtures/dashboard'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1', user: { id: 'owner-1' } } }),
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getAgencyOnboarding: vi.fn(), dismissAgencyOnboarding: vi.fn() },
}))

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useAgencyOnboarding', () => {
  beforeEach(() => {
    vi.mocked(dashboardService.getAgencyOnboarding)
      .mockReset()
      .mockResolvedValue(apiAgencyOnboarding)
    vi.mocked(dashboardService.dismissAgencyOnboarding).mockReset()
  })

  it('não busca os primeiros passos quando desabilitado', () => {
    const queryClient = new QueryClient()
    renderHook(() => useAgencyOnboarding(false), { wrapper: createWrapper(queryClient) })

    expect(dashboardService.getAgencyOnboarding).not.toHaveBeenCalled()
  })

  it('busca de novo ao voltar ao painel, mesmo com o cache ainda novo', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })
    const wrapper = createWrapper(queryClient)
    const first = renderHook(() => useAgencyOnboarding(true), { wrapper })
    await waitFor(() => expect(first.result.current.data).toEqual(apiAgencyOnboarding))
    first.unmount()

    renderHook(() => useAgencyOnboarding(true), { wrapper })

    await waitFor(() => expect(dashboardService.getAgencyOnboarding).toHaveBeenCalledTimes(2))
  })

  it('guarda no cache a resposta da dispensa, com a chave da fábrica', async () => {
    const dismissed = { ...apiAgencyOnboarding, dismissed: true }
    vi.mocked(dashboardService.dismissAgencyOnboarding).mockResolvedValue(dismissed)
    const queryClient = new QueryClient()
    const { result } = renderHook(() => useDismissAgencyOnboarding(), {
      wrapper: createWrapper(queryClient),
    })

    await act(() => result.current.mutateAsync())

    expect(queryClient.getQueryData(dashboardQueryKeys.agencyOnboarding('tenant-1'))).toEqual(
      dismissed,
    )
  })
})
