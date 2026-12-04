vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: 'authenticated',
    data: { tenantId: 'tenant-1', user: { id: 'user-1' }, role: 'OWNER' },
  }),
}))
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useUpdateLeadStage } from '../../hooks/use-leads'
import { crmService } from '../../services/crm-service'

vi.mock('../../services/crm-service', () => ({
  crmService: { updateLeadStage: vi.fn() },
}))

describe('useUpdateLeadStage', () => {
  it('opts into the global error snackbar, since the leads board shows no error of its own', async () => {
    vi.mocked(crmService.updateLeadStage).mockRejectedValue(new Error('HTTP 500'))
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useUpdateLeadStage(), { wrapper })

    act(() => result.current.mutate({ leadId: 'lead-1', stage: 'IN_CONTACT' }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(client.getMutationCache().getAll()[0].meta).toEqual({ errorToast: true })
  })
})
