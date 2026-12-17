import { describe, expect, it } from 'vitest'

import { csvText } from '../../utils/csv-file'
import { toPreviewGridRows } from '../../utils/preview-grid-rows'

describe('toPreviewGridRows', () => {
  it('summarizes a contract by its codes and tenant and names the column of each issue', () => {
    const party = { name: 'Rui', cpf: '11144477735', email: 'rui@example.test', phone: null }
    const rows = toPreviewGridRows(
      'contracts',
      [
        {
          rowNumber: 2,
          label: 'CTR-1 · IMV-1 · Rui',
          data: {
            code: 'CTR-1',
            propertyCode: 'IMV-1',
            type: 'RESIDENTIAL',
            amount: 2500,
            dueDay: 10,
            startDate: '2025-03-01',
            endDate: '2027-02-28',
            adjustmentIndex: 'IGPM',
            guaranteeType: 'DEPOSIT',
            notes: null,
            owner: { ...party, name: 'Ana' },
            tenant: party,
            guarantor: null,
          },
          issues: [],
        },
        {
          rowNumber: 3,
          label: 'CTR-2 · IMV-2 · Bia',
          data: null,
          issues: [
            { path: 'tenantCpf', message: 'CPF inválido.' },
            { path: '', message: 'Imóvel não importado.' },
          ],
        },
      ],
      { tenantCpf: 'CPF do locatário' },
    )

    expect(rows).toEqual([
      { id: 2, rowNumber: 2, ready: true, record: 'CTR-1 · IMV-1 · Rui', issues: [] },
      {
        id: 3,
        rowNumber: 3,
        ready: false,
        record: 'CTR-2 · IMV-2 · Bia',
        issues: ['CPF do locatário: CPF inválido.', 'Imóvel não importado.'],
      },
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
