import { describe, expect, it } from 'vitest'

import { SpreadsheetColumnsMissingError } from '@server/data-import/domain/errors'
import {
  matchesSpreadsheetLabel,
  resolveSpreadsheetColumns,
} from '@server/data-import/domain/spreadsheet-header'
import { spreadsheetColumns } from '@server/data-import/config/spreadsheet-labels'
import { contactImportColumns } from '@shared/contracts/imports/contact-import-columns'

const columns = spreadsheetColumns('contacts', contactImportColumns)

describe('spreadsheet headers', () => {
  it('matches a label ignoring case, accents and punctuation', () => {
    expect(matchesSpreadsheetLabel(' OBSERVACOES ', columns[4].headers)).toBe(true)
    expect(matchesSpreadsheetLabel('email', columns[1].headers)).toBe(true)
    expect(matchesSpreadsheetLabel('Correo electronico', columns[1].headers)).toBe(true)
    expect(matchesSpreadsheetLabel('Endereço', columns[1].headers)).toBe(false)
  })

  it.each([
    [['Nome', 'E-mail', 'Telefone', 'Tipo', 'Observações']],
    [['Type', 'Email', 'Name']],
    [['Nombre', 'Correo electrónico', 'Tipo', 'Notas']],
  ])('finds each column in any order and language: %j', (headers) => {
    const positions = resolveSpreadsheetColumns(headers, columns)

    expect(headers[positions.get('name')!]).toMatch(/^N/)
    expect(positions.get('type')).toBe(
      headers.findIndex((header) => header === 'Tipo' || header === 'Type'),
    )
  })

  it('lists the required columns that are missing', () => {
    expect(() => resolveSpreadsheetColumns(['Nome', 'Telefone'], columns)).toThrow(
      new SpreadsheetColumnsMissingError(['E-mail', 'Tipo']),
    )
  })
})
