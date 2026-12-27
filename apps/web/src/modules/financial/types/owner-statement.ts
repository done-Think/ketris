import type { ReactNode } from 'react'

import type { ApiOwnerStatement, ApiOwnerStatementProperty } from './service'

export type OwnerStatementExportFormat = 'csv' | 'pdf'

export interface OwnerStatementPageProps {
  notice?: ReactNode
}

export interface OwnerStatementExportRequest {
  month: string
  locale: string
  format: OwnerStatementExportFormat
}

export interface OwnerIncomeReportRequest {
  year: number
  locale: string
}

export interface OwnerIncomeReportButtonProps {
  years: number[]
  downloading: boolean
  onDownload: (year: number) => void
}

export interface OwnerStatementHeaderActionsProps {
  month: string
  months: string[]
  years: number[]
  exportingFormat: OwnerStatementExportFormat | null
  downloadingReport: boolean
  onMonthChange: (month: string) => void
  onExport: (format: OwnerStatementExportFormat) => void
  onDownloadReport: (year: number) => void
}

export interface OwnerStatementKpisProps {
  totals: ApiOwnerStatement['totals']
}

export interface OwnerStatementPropertyCardProps {
  property: ApiOwnerStatementProperty
}

export type OwnerStatementReceivedTableProps = Pick<ApiOwnerStatementProperty, 'received'>

export type OwnerStatementOpenTableProps = Pick<ApiOwnerStatementProperty, 'open'>
