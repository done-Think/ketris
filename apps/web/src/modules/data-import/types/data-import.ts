import type { components } from '@shared/types/generated/api'
import type { ContactImportData } from '@shared/types/generated/data-import/contact-import'
import type { ContractImportData } from '@shared/types/generated/data-import/contract-import'
import type { PropertyImportData } from '@shared/types/generated/data-import/property-import'
import type { importKinds } from '../config/import-steps'

export type ImportKind = (typeof importKinds)[number]

export type ImportRowIssue = components['schemas']['ImportRowIssue']

export interface ImportDataByKind {
  contacts: ContactImportData
  properties: PropertyImportData
  contracts: ContractImportData
}

export interface ImportPreviewRow<Kind extends ImportKind = ImportKind> {
  rowNumber: number
  label: string
  data: ImportDataByKind[Kind] | null
  issues: ImportRowIssue[]
}

export type ImportCommitRow<Kind extends ImportKind = ImportKind> = ImportDataByKind[Kind] & {
  rowNumber: number
}

export type ImportCommitResult = components['schemas']['ImportCommitResponse']['results'][number]

export type ImportRowStatus = 'ready' | 'invalid' | ImportCommitResult['outcome']

export interface ImportCommitProgress {
  done: number
  total: number
}

export interface ImportPreviewGridRow {
  id: number
  rowNumber: number
  status: ImportRowStatus
  record: string
  issues: string[]
}

export interface ImportStepPanelProps {
  kind: ImportKind
  hidden: boolean
}

export interface ImportDropzoneProps {
  disabled: boolean
  onFile: (file: File) => void
}

export interface ImportPreviewGridProps {
  rows: ImportPreviewGridRow[]
}
