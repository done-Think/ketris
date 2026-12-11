import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useImportPreview } from '../../hooks/use-import-preview'

const service = vi.hoisted(() => ({ preview: vi.fn() }))

vi.mock('../../services/import-service', () => ({ importService: service }))
vi.mock('@shared/hooks/use-query-scope', () => ({
  useQueryScope: () => ({ scope: ['tenant-1', 'owner-1', 'OWNER'] }),
}))

describe('useImportPreview', () => {
  it('sends the file to the step of the spreadsheet, keyed by the signed-in tenant', async () => {
    service.preview.mockResolvedValue([])
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const file = new File(['Código'], 'imoveis.csv', { type: 'text/csv' })
    const { result } = renderHook(() => useImportPreview('properties'), { wrapper })

    act(() => result.current.mutate(file))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(service.preview).toHaveBeenCalledWith('properties', file)
    expect(client.getMutationCache().getAll()[0].options.mutationKey).toEqual([
      'data-import',
      'tenant-1',
      'owner-1',
      'OWNER',
      'properties',
      'preview',
    ])
  })
})
