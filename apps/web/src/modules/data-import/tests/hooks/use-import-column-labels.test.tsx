import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { contractImportColumns } from '@shared/contracts/imports/contract-import-columns'

import { useImportColumnLabels } from '../../hooks/use-import-column-labels'

describe('useImportColumnLabels', () => {
  it('names every template column of the step in the user language', () => {
    const { result } = renderHook(() => useImportColumnLabels('contracts'))

    expect(Object.keys(result.current)).toEqual(contractImportColumns.map((column) => column.key))
    expect(result.current.tenantCpf).toBe('CPF do locatário')
    expect(result.current.guarantorName).toBe('Nome do fiador')
  })
})
