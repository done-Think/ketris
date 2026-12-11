import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { queryDomainKeys } from '@shared/config/query-domains'

import { useImportCommit } from '../../hooks/use-import-commit'

const service = vi.hoisted(() => ({ commit: vi.fn() }))

vi.mock('../../services/import-service', () => ({ importService: service }))
vi.mock('@shared/hooks/use-query-scope', () => ({
  useQueryScope: () => ({ scope: ['tenant-1', 'owner-1', 'OWNER'] }),
}))

function contactRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    rowNumber: index + 2,
    name: `Contato ${index}`,
    email: `contato-${index}@example.test`,
    phone: null,
    type: 'RENTER' as const,
    notes: null,
  }))
}

function renderCommit(client: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(() => useImportCommit('contacts'), { wrapper })
}

beforeEach(() => vi.clearAllMocks())

describe('useImportCommit', () => {
  it('sends the rows in batches of 50 and refreshes the contacts afterwards', async () => {
    service.commit.mockImplementation((_kind, rows: { rowNumber: number }[]) =>
      Promise.resolve(rows.map(({ rowNumber }) => ({ rowNumber, outcome: 'created', issues: [] }))),
    )
    const client = new QueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderCommit(client)

    act(() => result.current.mutate(contactRows(120)))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(service.commit.mock.calls.map(([kind, rows]) => [kind, rows.length])).toEqual([
      ['contacts', 50],
      ['contacts', 50],
      ['contacts', 20],
    ])
    expect(result.current.data).toHaveLength(120)
    expect(result.current.progress).toEqual({ done: 120, total: 120 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryDomainKeys.crmContacts })
  })

  it('stops at the batch that failed, keeping the progress of the saved ones', async () => {
    service.commit
      .mockImplementationOnce((_kind, rows: { rowNumber: number }[]) =>
        Promise.resolve(
          rows.map(({ rowNumber }) => ({ rowNumber, outcome: 'created', issues: [] })),
        ),
      )
      .mockRejectedValueOnce(new Error('network'))
    const { result } = renderCommit(new QueryClient())

    act(() => result.current.mutate(contactRows(80)))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(service.commit).toHaveBeenCalledTimes(2)
    expect(result.current.progress).toEqual({ done: 50, total: 80 })
  })
})
