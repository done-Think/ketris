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

import { RecentTenantsTable } from '../../components/RecentTenantsTable'

describe('RecentTenantsTable columns', () => {
  it('keeps the same column definitions across re-renders with the same props', () => {
    const { rerender } = render(<RecentTenantsTable tenants={[]} />)
    rerender(<RecentTenantsTable tenants={[]} />)

    expect(grid.columns).toHaveLength(2)
    expect(grid.columns[1]).toBe(grid.columns[0])
  })
})
