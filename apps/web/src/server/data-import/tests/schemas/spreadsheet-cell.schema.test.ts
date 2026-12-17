import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import {
  spreadsheetDateCellSchema,
  spreadsheetDecimalCellSchema,
  spreadsheetTextCellSchema,
} from '@server/data-import/schemas/spreadsheet-cell.schema'

function issueKey(result: z.SafeParseReturnType<unknown, unknown>) {
  const issue = result.error?.issues[0] as { params?: { i18nKey?: string } } | undefined
  return issue?.params?.i18nKey
}

describe('spreadsheet cell schemas', () => {
  it('trims a text cell', () => {
    expect(spreadsheetTextCellSchema.parse('  Casa Azul ')).toBe('Casa Azul')
  })

  it.each(['=1+1', '+5511999999999', '-10', '@SUM(A1)', ' \t=HYPERLINK("x")'])(
    'refuses the formula-like text cell %j',
    (value) => {
      const result = spreadsheetTextCellSchema.safeParse(value)

      expect(result.success).toBe(false)
      expect(issueKey(result)).toBe('spreadsheetFormulaNotAllowed')
    },
  )

  it.each([
    ['1.234,56', 'pt-BR', 1234.56],
    ['1234,5', 'pt-BR', 1234.5],
    ['1.500', 'pt-BR', 1500],
    ['1,234.56', 'en-US', 1234.56],
    ['12.345,67', 'es-ES', 12345.67],
  ] as const)('reads the number %j in %s', (value, locale, expected) => {
    expect(spreadsheetDecimalCellSchema(locale).parse(value)).toBe(expected)
  })

  it.each(['abc', '1,2,3', 'R$ 10', ''])('refuses the number %j', (value) => {
    const result = spreadsheetDecimalCellSchema('pt-BR').safeParse(value)

    expect(result.success).toBe(false)
    expect(issueKey(result)).toBe('spreadsheetNumberInvalid')
  })

  it('reads a date cell as a calendar day', () => {
    expect(spreadsheetDateCellSchema('pt-BR').parse('05/01/2027').toISOString()).toBe(
      '2027-01-05T00:00:00.000Z',
    )
  })

  it('refuses a date that does not exist', () => {
    const result = spreadsheetDateCellSchema('pt-BR').safeParse('30/02/2027')

    expect(result.success).toBe(false)
    expect(issueKey(result)).toBe('spreadsheetDateInvalid')
  })
})
