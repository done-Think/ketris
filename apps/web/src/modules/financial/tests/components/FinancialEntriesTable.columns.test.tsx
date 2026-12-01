const grid = vi.hoisted(() => ({ columns: [] as unknown[] }))
vi.mock('@mui/x-data-grid', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mui/x-data-grid')>()),
  DataGrid: ({ columns }: { columns: unknown }) => {
    grid.columns.push(columns)
    return null
  },
}))
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { FinancialEntriesTable } from '../../components/FinancialEntriesTable'

describe('FinancialEntriesTable columns', () => {
  it('keeps the same column definitions across re-renders with the same props', () => {
    const onOpen = vi.fn()
    const { rerender } = render(<FinancialEntriesTable entries={[]} onOpen={onOpen} />)
    rerender(<FinancialEntriesTable entries={[]} onOpen={onOpen} />)

    expect(grid.columns).toHaveLength(2)
    expect(grid.columns[1]).toBe(grid.columns[0])
  })
})
