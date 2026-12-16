import type { UserRole } from '@server/auth/domain/user.entity'
import type { AppLocale } from '@/i18n/types/locale.types'
import type { importRowOutcomes } from '@shared/contracts/imports/import-outcomes'
import type { ApiErrorCode } from '@shared/types/api-error'

export interface ImportRowIssue {
  path: string
  message: string
  code?: ApiErrorCode
}

export interface ImportPreviewRow<Data> {
  rowNumber: number
  label: string
  data: Data | null
  issues: ImportRowIssue[]
}

export type ImportRowOutcome = (typeof importRowOutcomes)[number]

export interface ImportCommitResult {
  rowNumber: number
  outcome: ImportRowOutcome
  issues: ImportRowIssue[]
}

export interface ImportActor {
  actorTenantId: string
  actorId: string
  actorRole: UserRole
}

export interface SpreadsheetPreviewInput extends ImportActor {
  body: Uint8Array
  locale: AppLocale
}

export interface ImportCommitInput<Row> extends ImportActor {
  rows: Row[]
}

export interface SpreadsheetUniqueColumn<Key extends string, Data> {
  key: Key
  value: (data: Data) => string
}
