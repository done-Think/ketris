import type { ApiOwnerStatement, ApiOwnerStatementProperty } from './service'

export type OwnerStatementExportFormat = 'csv' | 'pdf'

export interface OwnerStatementExportRequest {
  month: string
  locale: string
  format: OwnerStatementExportFormat
}

export interface OwnerStatementHeaderActionsProps {
  month: string
  months: string[]
  exportingFormat: OwnerStatementExportFormat | null
  onMonthChange: (month: string) => void
  onExport: (format: OwnerStatementExportFormat) => void
}

export interface OwnerStatementKpisProps {
  totals: ApiOwnerStatement['totals']
}

export interface OwnerStatementPropertyCardProps {
  property: ApiOwnerStatementProperty
}

export type OwnerStatementReceivedTableProps = Pick<ApiOwnerStatementProperty, 'received'>

export type OwnerStatementOpenTableProps = Pick<ApiOwnerStatementProperty, 'open'>
