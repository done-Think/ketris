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

export interface ImportPreviewGridRow {
  id: number
  rowNumber: number
  ready: boolean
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
