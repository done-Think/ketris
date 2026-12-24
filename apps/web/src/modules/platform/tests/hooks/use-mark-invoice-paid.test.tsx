import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { platformQueryKeys } from '../../config/platform-query-keys'
import { useMarkInvoicePaid } from '../../hooks/use-tenants'
import { tenantService } from '../../services/tenant-service'

const { useSession } = vi.hoisted(() => ({ useSession: vi.fn() }))
vi.mock('next-auth/react', () => ({ useSession }))
vi.mock('../../services/tenant-service', () => ({
  tenantService: { markInvoicePaid: vi.fn() },
}))

describe('useMarkInvoicePaid', () => {
  it('reloads the invoices even when the payment is refused because another admin already paid', async () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        accessToken: 'token',
        scope: 'platform',
        platformRole: 'ADMIN',
        user: { id: 'admin-1' },
        expires: '2099-01-01T00:00:00Z',
      },
      status: 'authenticated',
      update: vi.fn(),
    } as unknown as ReturnType<typeof useSession>)
    vi.mocked(tenantService.markInvoicePaid).mockRejectedValue(new Error('already paid'))
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useMarkInvoicePaid(), { wrapper })
    await act(async () => {
      await result.current
        .mutateAsync({ tenantId: 'tenant-1', invoiceId: 'inv-1' })
        .catch(() => undefined)
    })

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: platformQueryKeys.all(['admin-1', 'ADMIN']),
    })
  })
})
