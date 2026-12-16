import { describe, expect, it } from 'vitest'

import { SpreadsheetColumnsMissingError } from '@server/data-import/domain/errors'
import {
  matchesSpreadsheetLabel,
  resolveSpreadsheetColumns,
  spreadsheetColumnKey,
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
    const positions = resolveSpreadsheetColumns(headers, columns, 'pt-BR')

    expect(headers[positions.get('name')!]).toMatch(/^N/)
    expect(positions.get('type')).toBe(
      headers.findIndex((header) => header === 'Tipo' || header === 'Type'),
    )
  })

  it('lists the required columns that are missing in the request locale', () => {
    expect(() => resolveSpreadsheetColumns(['Nome', 'Telefone'], columns, 'pt-BR')).toThrow(
      new SpreadsheetColumnsMissingError(['E-mail', 'Tipo']),
    )
    expect(() => resolveSpreadsheetColumns(['Name', 'Phone'], columns, 'en-US')).toThrow(
      new SpreadsheetColumnsMissingError(['Email', 'Type']),
    )
  })

  it('names the column of a nested issue path the way the template does', () => {
    expect(spreadsheetColumnKey('tenant.cpf')).toBe('tenantCpf')
    expect(spreadsheetColumnKey('guarantor.name')).toBe('guarantorName')
    expect(spreadsheetColumnKey('endDate')).toBe('endDate')
  })
})
