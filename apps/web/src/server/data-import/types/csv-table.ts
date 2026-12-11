export interface CsvRow {
  rowNumber: number
  cells: string[]
}

export interface CsvTable {
  headers: string[]
  rows: CsvRow[]
}

export type CsvDelimiter = ';' | ','
