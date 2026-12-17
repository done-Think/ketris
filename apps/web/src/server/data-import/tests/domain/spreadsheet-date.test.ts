import { describe, expect, it } from 'vitest'

import { parseSpreadsheetDate } from '@server/data-import/domain/spreadsheet-date'

describe('parseSpreadsheetDate', () => {
  it.each([
    ['31/12/2026', 'pt-BR'],
    ['31/12/2026', 'es-ES'],
    ['12/31/2026', 'en-US'],
    ['2026-12-31', 'pt-BR'],
    ['2026-12-31', 'en-US'],
    [' 31/12/2026 ', 'pt-BR'],
  ])('reads %j in %s as the same calendar day at UTC midnight', (value, locale) => {
    expect(parseSpreadsheetDate(value, locale)?.toISOString()).toBe('2026-12-31T00:00:00.000Z')
  })

  it('reads a single-digit day and month', () => {
    expect(parseSpreadsheetDate('1/2/2027', 'pt-BR')?.toISOString()).toBe(
      '2027-02-01T00:00:00.000Z',
    )
  })

  it.each([
    ['31/02/2026', 'pt-BR'],
    ['12/31/2026', 'pt-BR'],
    ['31/12/2026', 'en-US'],
    ['2026-02-30', 'pt-BR'],
    ['31-12-2026', 'pt-BR'],
    ['46022', 'pt-BR'],
    ['', 'pt-BR'],
  ])('refuses %j in %s', (value, locale) => {
    expect(parseSpreadsheetDate(value, locale)).toBeNull()
  })
})
