import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { propertyQueryKeys } from '../../config/property-query-keys'
import { usePropertyHistory, usePropertyHistoryEvent } from '../../hooks/use-property-history'
import { propertyHistoryService } from '../../services/property-history-service'
import type { PropertyHistoryEvent, PropertyHistoryPage } from '../../types/property-history'
import { TestProviders, createTestQueryClient } from '@/test/render'

const { session } = vi.hoisted(() => ({
  session: { tenantId: 'tenant-1', role: 'AGENT', user: { id: 'agent-1' } },
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: session, status: 'authenticated' }),
}))
vi.mock('../../services/property-history-service', () => ({
  propertyHistoryService: { list: vi.fn(), get: vi.fn() },
}))

const event: PropertyHistoryEvent = {
  id: 'event-1',
  action: 'UPDATED',
  actorName: 'Ana Corretora',
  actorRole: 'AGENT',
  createdAt: '2026-11-11T12:00:00.000Z',
  fields: ['price'],
  changes: [{ field: 'price', before: 400000, after: 420000 }],
}
const page: PropertyHistoryPage = {
  events: [
    {
      id: event.id,
      action: event.action,
      actorName: event.actorName,
      actorRole: event.actorRole,
      createdAt: event.createdAt,
      fields: event.fields,
    },
  ],
  pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
}

let client: ReturnType<typeof createTestQueryClient>
const wrapper = ({ children }: { children: ReactNode }) => (
  <TestProviders client={client}>{children}</TestProviders>
)

beforeEach(() => {
  vi.resetAllMocks()
  session.tenantId = 'tenant-1'
  session.role = 'AGENT'
  session.user.id = 'agent-1'
  client = createTestQueryClient()
})

describe('property history hooks', () => {
  it('stores the history page under the property key factory with the session scope', async () => {
    vi.mocked(propertyHistoryService.list).mockResolvedValue(page)
    const { result } = renderHook(() => usePropertyHistory('property-1', 2), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual(page))
    const key = propertyQueryKeys.history('property-1', 'tenant-1', 'agent-1', 'AGENT', 2)
    expect(client.getQueryData(key)).toEqual(page)
    expect(client.getQueryCache().find({ queryKey: key })?.meta).toEqual({
      scope: ['tenant-1', 'agent-1', 'AGENT'],
    })
  })

  it('stores the history event under the property key factory', async () => {
    vi.mocked(propertyHistoryService.get).mockResolvedValue(event)
    const { result } = renderHook(() => usePropertyHistoryEvent('property-1', 'event-1'), {
      wrapper,
    })

    await waitFor(() => expect(result.current.data).toEqual(event))
    const key = propertyQueryKeys.historyEvent(
      'property-1',
      'tenant-1',
      'agent-1',
      'AGENT',
      'event-1',
    )
    expect(client.getQueryData(key)).toEqual(event)
  })

  it('does not request the history for a renter or before the tenant is resolved', () => {
    session.role = 'RENTER'
    renderHook(() => usePropertyHistory('property-1', 1), { wrapper })
    session.role = 'AGENT'
    session.tenantId = ''
    renderHook(() => usePropertyHistoryEvent('property-1', 'event-1'), { wrapper })

    expect(propertyHistoryService.list).not.toHaveBeenCalled()
    expect(propertyHistoryService.get).not.toHaveBeenCalled()
  })
})
