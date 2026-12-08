vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: 'authenticated',
    data: { tenantId: 'tenant-1', user: { id: 'user-1' }, role: 'OWNER' },
  }),
}))
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useInvalidateContracts } from '../../hooks/use-invalidate-contracts'

/** Keys exactly as the owning modules build them today. */
const otherModuleQueries = {
  agendaEvents: ['agenda', 'events', 'tenant-1', '2026-12-01', '2026-12-31', 'user-1', 'OWNER'],
  financialCharges: ['financial', 'tenant-1', 'charges', 'list', 'actor', {}],
  maintenanceList: ['maintenance', 'tenant-1', 'list', {}],
  crmOpportunities: ['crm', 'opportunities', 'tenant-1', 'list', [], {}],
  crmProperties: ['crm', 'properties', 'tenant-1', 'list', [], {}],
  properties: ['properties', 'page', 'tenant-1', 'user-1', 'OWNER', {}],
}

describe('useInvalidateContracts', () => {
  it('marks the data of every module affected by a contract change as stale', async () => {
    const client = new QueryClient()
    for (const key of Object.values(otherModuleQueries)) client.setQueryData(key, { cached: true })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useInvalidateContracts(), { wrapper })

    await act(() => result.current())

    for (const [name, key] of Object.entries(otherModuleQueries)) {
      expect({ name, invalidated: client.getQueryState(key)?.isInvalidated }).toEqual({
        name,
        invalidated: true,
      })
    }
  })
})
