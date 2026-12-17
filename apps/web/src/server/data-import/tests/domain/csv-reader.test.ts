// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { readCsv } from '@server/data-import/domain/csv-reader'
import {
  SpreadsheetEmptyError,
  SpreadsheetFormatUnsupportedError,
  SpreadsheetMalformedError,
  SpreadsheetTooLargeError,
  SpreadsheetTooManyRowsError,
} from '@server/data-import/domain/errors'
import {
  spreadsheetMaxBytes,
  spreadsheetMaxRows,
} from '@shared/contracts/imports/spreadsheet-limits'

const utf8 = (text: string) => new TextEncoder().encode(text)

describe('readCsv', () => {
  it('reads a semicolon spreadsheet as saved by Excel in Brazil', () => {
    expect(
      readCsv(utf8('Nome;E-mail\r\nAna;ana@example.test\r\nBia;bia@example.test\r\n')),
    ).toEqual({
      headers: ['Nome', 'E-mail'],
      rows: [
        { rowNumber: 2, cells: ['Ana', 'ana@example.test'] },
        { rowNumber: 3, cells: ['Bia', 'bia@example.test'] },
      ],
    })
  })

  it('detects the comma delimiter from the header', () => {
    expect(readCsv(utf8('Name,Email\nAna,ana@example.test')).rows).toEqual([
      { rowNumber: 2, cells: ['Ana', 'ana@example.test'] },
    ])
  })

  it('keeps delimiters, line breaks and escaped quotes inside quoted cells', () => {
    const table = readCsv(utf8('Título;Notas\n"Casa; centro";"Linha 1\nLinha ""2"""\nApto;\n'))

    expect(table.rows).toEqual([
      { rowNumber: 2, cells: ['Casa; centro', 'Linha 1\nLinha "2"'] },
      { rowNumber: 3, cells: ['Apto', ''] },
    ])
  })

  it('drops the UTF-8 byte order mark from the first header', () => {
    const body = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('Código;Valor\nA1;10')])

    expect(readCsv(body).headers).toEqual(['Código', 'Valor'])
  })

  it('falls back to Windows-1252 when the file is not valid UTF-8', () => {
    const body = Uint8Array.from('Nome\nJoão Araújo', (char) => char.charCodeAt(0))

    expect(readCsv(body).rows[0].cells).toEqual(['João Araújo'])
  })

  it('skips blank lines but keeps the spreadsheet row numbers', () => {
    expect(readCsv(utf8('Nome\n\n;\nAna\n')).rows).toEqual([{ rowNumber: 4, cells: ['Ana'] }])
  })

  it('returns formula-like cells as text without evaluating them', () => {
    expect(readCsv(utf8('Nome\n=HYPERLINK("x")')).rows[0].cells).toEqual(['=HYPERLINK("x")'])
  })

  it.each([
    ['an XLSX (ZIP) file', new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...utf8('Nome\nAna')])],
    ['a file with a NUL byte', new Uint8Array([...utf8('Nome\nA'), 0x00, ...utf8('na')])],
    ['a UTF-16 file', new Uint8Array([0xff, 0xfe, 0x4e, 0x00, 0x0a, 0x00, 0x41, 0x00])],
  ])('refuses %s', (_, body) => {
    expect(() => readCsv(body)).toThrow(SpreadsheetFormatUnsupportedError)
  })

  it('refuses a quote that is never closed', () => {
    expect(() => readCsv(utf8('Nome\n"Ana\n'))).toThrow(SpreadsheetMalformedError)
  })

  it.each([
    ['empty', ''],
    ['header only', 'Nome;E-mail\r\n'],
    ['blank lines only', '\n;\n\n'],
  ])('refuses a spreadsheet that is %s', (_, text) => {
    expect(() => readCsv(utf8(text))).toThrow(SpreadsheetEmptyError)
  })

  it('accepts the row limit and refuses one row more', () => {
    const rows = (count: number) => 'Nome\n' + 'Ana\n'.repeat(count)

    expect(readCsv(utf8(rows(spreadsheetMaxRows))).rows).toHaveLength(spreadsheetMaxRows)
    expect(() => readCsv(utf8(rows(spreadsheetMaxRows + 1)))).toThrow(SpreadsheetTooManyRowsError)
  })

  it('accepts a file of exactly the size limit and refuses one byte more', () => {
    const file = (bytes: number) => utf8('Nome\n' + 'A'.repeat(bytes - 'Nome\n'.length))

    expect(readCsv(file(spreadsheetMaxBytes)).rows).toHaveLength(1)
    expect(() => readCsv(file(spreadsheetMaxBytes + 1))).toThrow(SpreadsheetTooLargeError)
    expect(() => readCsv(file(spreadsheetMaxBytes + 1))).toThrow(
      `O limite é ${spreadsheetMaxBytes / (1024 * 1024)}MB.`,
    )
  })
})
