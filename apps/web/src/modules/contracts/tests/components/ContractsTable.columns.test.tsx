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

import { ContractsTable } from '../../components/ContractsTable'

const props = {
  contracts: [],
  totalCount: 0,
  onContractAction: vi.fn(),
  onContractSelect: vi.fn(),
  loading: false,
  paginationModel: { page: 0, pageSize: 10 },
  onPaginationModelChange: vi.fn(),
  sortModel: [],
  onSortModelChange: vi.fn(),
}

describe('ContractsTable columns', () => {
  it('keeps the same column definitions across re-renders with the same props', () => {
    const { rerender } = render(<ContractsTable {...props} />)
    rerender(<ContractsTable {...props} />)

    expect(grid.columns).toHaveLength(2)
    expect(grid.columns[1]).toBe(grid.columns[0])
  })
})
