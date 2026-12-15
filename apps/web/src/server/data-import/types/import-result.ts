import type { UserRole } from '@server/auth/domain/user.entity'
import type { AppLocale } from '@/i18n/types/locale.types'

export interface ImportRowIssue {
  path: string
  message: string
}

export interface ImportPreviewRow<Data> {
  rowNumber: number
  label: string
  data: Data | null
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

export interface SpreadsheetUniqueColumn<Key extends string, Data> {
  key: Key
  value: (data: Data) => string
}
