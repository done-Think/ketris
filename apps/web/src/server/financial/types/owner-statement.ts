import type { UserRole } from '@server/auth/domain/user.entity'
import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { ChargeExportLocale, ChargeStatus } from './charge'
import type { StoredCharge } from './charge-entity'

export interface OwnerStatementScope {
  userId: string
  ownedPropertiesTenantId: string | null
}

export interface GetOwnerStatementInput {
  actorId: string
  actorTenantId: string
  actorRole: UserRole
  month?: CalendarMonth
}

export interface OwnerStatementContract {
  id: string
  code: string
  agencyName: string
  propertyId: string
  propertyTitle: string
  propertyAddress: string | null
}

export interface OwnerStatementSource {
  contracts: OwnerStatementContract[]
  charges: StoredCharge[]
}

export interface OwnerStatementReceivedCharge {
  chargeId: string
  code: string
  contractCode: string | null
  dueDate: Date
  paidAt: Date
  rent: number
  lateFees: number
  received: number
}

export interface OwnerStatementOpenCharge {
  chargeId: string
  code: string
  contractCode: string | null
  dueDate: Date
  amount: number
  status: ChargeStatus
}

export interface OwnerStatementTotals {
  rent: number
  lateFees: number
  received: number
  open: number
}

export interface OwnerStatementProperty {
  propertyId: string
  propertyTitle: string
  propertyAddress: string | null
  agencyName: string
  contracts: { id: string; code: string }[]
  received: OwnerStatementReceivedCharge[]
  open: OwnerStatementOpenCharge[]
  totals: OwnerStatementTotals
}

export interface OwnerStatement {
  month: CalendarMonth
  properties: OwnerStatementProperty[]
  totals: OwnerStatementTotals
}

export type OwnerStatementExportFormat = 'csv' | 'pdf'

export interface ExportOwnerStatementInput extends GetOwnerStatementInput {
  month: CalendarMonth
  locale: ChargeExportLocale
  format: OwnerStatementExportFormat
}

export interface OwnerStatementFile {
  fileName: string
  contentType: string
  content: string | Uint8Array
}

export interface OwnerStatementPdfInput {
  statement: OwnerStatement
  locale: ChargeExportLocale
  generatedAt: Date
}

export interface OwnerStatementLabels {
  title: string
  generatedAt: string
  totals: { received: string; lateFees: string; open: string }
  managedBy: string
  contracts: string
  receivedTitle: string
  openTitle: string
  noReceived: string
  noOpen: string
  propertyTotal: string
  empty: string
  columns: {
    property: string
    contract: string
    code: string
    status: string
    dueDate: string
    paidAt: string
    rent: string
    lateFees: string
    received: string
    amount: string
  }
}

export interface OwnerStatementPdfColumn {
  label: string
  share: number
  alignRight?: boolean
}
