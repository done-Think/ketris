import { describe, expect, it } from 'vitest'

import type { ImportPreviewRow } from '../../types/data-import'
import { csvText } from '../../utils/csv-file'
import { toCommitRows, toPreviewGridRows } from '../../utils/preview-grid-rows'

const party = { name: 'Rui', cpf: '11144477735', email: 'rui@example.test', phone: null }
const contract = {
  code: 'CTR-1',
  propertyCode: 'IMV-1',
  type: 'RESIDENTIAL' as const,
  amount: 2500,
  dueDay: 10,
  startDate: '2025-03-01',
  endDate: '2027-02-28',
  adjustmentIndex: 'IGPM' as const,
  guaranteeType: 'DEPOSIT' as const,
  notes: null,
  owner: { ...party, name: 'Ana' },
  tenant: party,
  guarantor: null,
}
const rows: ImportPreviewRow<'contracts'>[] = [
  { rowNumber: 2, label: 'CTR-1 · IMV-1 · Rui', data: contract, issues: [] },
  {
    rowNumber: 3,
    label: 'CTR-3 · IMV-3 · Bia',
    data: null,
    issues: [
      { path: 'tenantCpf', message: 'CPF inválido.' },
      { path: '', message: 'Imóvel não importado.' },
    ],
  },
  { rowNumber: 4, label: 'CTR-2 · IMV-1 · Rui', data: { ...contract, code: 'CTR-2' }, issues: [] },
]

const unknownCode = 'This row could not be imported.'

describe('toPreviewGridRows', () => {
  it('summarizes a contract by its codes and tenant and names the column of each issue', () => {
    expect(
      toPreviewGridRows('contracts', rows, [], { tenantCpf: 'CPF do locatário' }, {}, unknownCode),
    ).toEqual([
      { id: 2, rowNumber: 2, status: 'ready', record: 'CTR-1 · IMV-1 · Rui', issues: [] },
      {
        id: 3,
        rowNumber: 3,
        status: 'invalid',
        record: 'CTR-3 · IMV-3 · Bia',
        issues: ['CPF do locatário: CPF inválido.', 'Imóvel não importado.'],
      },
      { id: 4, rowNumber: 4, status: 'ready', record: 'CTR-2 · IMV-1 · Rui', issues: [] },
    ])
  })

  it('shows the outcome of each imported row, translating the known error codes', () => {
    const gridRows = toPreviewGridRows(
      'contracts',
      rows,
      [
        { rowNumber: 2, outcome: 'existing', issues: [] },
        {
          rowNumber: 4,
          outcome: 'failed',
          issues: [
            {
              path: '',
              message: 'O imóvel já tem um contrato ativo. Encerre-o antes de ativar outro.',
              code: 'CONTRACT_PROPERTY_HAS_ACTIVE_CONTRACT',
            },
          ],
        },
      ],
      {},
      { CONTRACT_PROPERTY_HAS_ACTIVE_CONTRACT: 'The property already has an active contract.' },
      unknownCode,
    )

    expect(gridRows.map(({ status, issues }) => ({ status, issues }))).toEqual([
      { status: 'existing', issues: [] },
      { status: 'invalid', issues: ['CPF inválido.', 'Imóvel não importado.'] },
      { status: 'failed', issues: ['The property already has an active contract.'] },
    ])
  })

  it('shows the generic message for a commit error code without a translation', () => {
    const gridRows = toPreviewGridRows(
      'contracts',
      rows,
      [
        {
          rowNumber: 2,
          outcome: 'failed',
          issues: [{ path: '', message: 'Sem acesso ao CRM.', code: 'FORBIDDEN' }],
        },
      ],
      {},
      {},
      unknownCode,
    )

    expect(gridRows[0]).toMatchObject({ status: 'failed', issues: [unknownCode] })
  })
})

describe('toCommitRows', () => {
  it('sends only the valid rows, each with its spreadsheet line', () => {
    expect(toCommitRows(rows)).toEqual([
      { ...contract, rowNumber: 2 },
      { ...contract, code: 'CTR-2', rowNumber: 4 },
    ])
  })
})

describe('csvText', () => {
  it('starts with the byte order mark and quotes the cells that would break the line', () => {
    expect(
      csvText([
        ['Linha', 'Problemas'],
        ['2', 'Valor; com "aspas"'],
      ]),
    ).toBe('\uFEFFLinha;Problemas\r\n2;"Valor; com ""aspas"""\r\n')
  })
})
