import { startsWithBytes } from '@server/shared/images/image-signatures'
import {
  spreadsheetMaxBytes,
  spreadsheetMaxRows,
} from '@shared/contracts/imports/spreadsheet-limits'
import type { CsvDelimiter, CsvTable } from '../types/csv-table'
import {
  SpreadsheetEmptyError,
  SpreadsheetFormatUnsupportedError,
  SpreadsheetMalformedError,
  SpreadsheetTooLargeError,
  SpreadsheetTooManyRowsError,
} from './errors'

const zipSignature = [0x50, 0x4b, 0x03, 0x04]

export function readCsv(body: Uint8Array): CsvTable {
  if (body.byteLength > spreadsheetMaxBytes) throw new SpreadsheetTooLargeError()
  if (startsWithBytes(body, zipSignature) || body.includes(0))
    throw new SpreadsheetFormatUnsupportedError()
  const text = decodeText(body)
  const [header, ...rows] = parseRecords(text, detectDelimiter(text))
    .map((cells, index) => ({ rowNumber: index + 1, cells }))
    .filter((row) => row.cells.some((cell) => cell.trim() !== ''))
  if (!header || rows.length === 0) throw new SpreadsheetEmptyError()
  if (rows.length > spreadsheetMaxRows) throw new SpreadsheetTooManyRowsError(spreadsheetMaxRows)
  return { headers: header.cells.map((cell) => cell.trim()), rows }
}

function decodeText(body: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body)
  } catch {
    return new TextDecoder('windows-1252').decode(body)
  }
}

function detectDelimiter(text: string): CsvDelimiter {
  const [firstLine = ''] = text.split(/\r\n|\n|\r/, 1)
  const count = (delimiter: CsvDelimiter) => firstLine.split(delimiter).length
  return count(',') > count(';') ? ',' : ';'
}

function parseRecords(text: string, delimiter: CsvDelimiter): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else quoted = false
    } else if (char === '"' && cell === '') quoted = true
    else if (char === delimiter) {
      record.push(cell)
      cell = ''
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      records.push([...record, cell])
      record = []
      cell = ''
    } else cell += char
  }
  if (quoted) throw new SpreadsheetMalformedError()
  if (cell !== '' || record.length > 0) records.push([...record, cell])
  return records
}
