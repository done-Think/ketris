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

import { PropertiesTable } from '../../components/PropertiesTable'

const props = {
  sortModel: [],
  onSortChange: vi.fn(),
  page: 0,
  pageSize: 10,
  inventoryCount: 0,
  onPaginationChange: vi.fn(),
  properties: [],
  totalCount: 0,
  onPropertySelect: vi.fn(),
  onCreateProperty: vi.fn(),
}

describe('PropertiesTable columns', () => {
  it.each([false, true])(
    'keeps the same column definitions across re-renders (readOnly=%s)',
    (readOnly) => {
      grid.columns.length = 0
      const { rerender } = render(<PropertiesTable {...props} readOnly={readOnly} />)
      rerender(<PropertiesTable {...props} readOnly={readOnly} />)

      expect(grid.columns).toHaveLength(2)
      expect(grid.columns[1]).toBe(grid.columns[0])
    },
  )
})
