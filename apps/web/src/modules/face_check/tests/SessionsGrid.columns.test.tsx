const grid = vi.hoisted(() => ({ columns: [] as unknown[] }))
vi.mock('@mui/x-data-grid', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mui/x-data-grid')>()),
  DataGrid: ({ columns }: { columns: unknown }) => {
    grid.columns.push(columns)
    return null
  },
}))
import { render } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { SessionsGrid } from '../components/console/sessions/SessionsGrid'
import type { SessionListParams } from '../types/console.types'

const params = { filter: 'all', page: 0, search: '' } as unknown as SessionListParams
const now = new Date('2026-12-01T12:00:00Z')

describe('SessionsGrid columns', () => {
  it('keeps the same column definitions across re-renders with the same props', () => {
    const onPageChange = vi.fn()
    const rows: never[] = []
    const element = () => (
      <NextIntlClientProvider locale="pt-BR" messages={{}} now={now}>
        <SessionsGrid
          params={params}
          rows={rows}
          total={0}
          loading={false}
          onPageChange={onPageChange}
        />
      </NextIntlClientProvider>
    )
    const { rerender } = render(element())
    rerender(element())

    expect(grid.columns).toHaveLength(2)
    expect(grid.columns[1]).toBe(grid.columns[0])
  })
})
