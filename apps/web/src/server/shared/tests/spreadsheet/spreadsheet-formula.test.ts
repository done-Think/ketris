import { describe, expect, it } from 'vitest'

import { startsLikeSpreadsheetFormula } from '@server/shared/spreadsheet/spreadsheet-formula'

describe('startsLikeSpreadsheetFormula', () => {
  it.each(['=1+1', '+55', '-10', '@SUM(A1)', '\t=1', '\r=1'])('flags %j', (text) => {
    expect(startsLikeSpreadsheetFormula(text)).toBe(true)
  })

  it.each(['Casa', '1.234,56', 'a=b', ''])('accepts %j', (text) => {
    expect(startsLikeSpreadsheetFormula(text)).toBe(false)
  })
})
