import type { UserRole } from '@server/auth/domain/user.entity'

import type { ChargeExportLocale } from './charge'
import type { StoredCharge } from './charge-entity'

export interface GetOwnerIncomeReportInput {
  actorId: string
  actorTenantId: string
  actorRole: UserRole
  year: number
  locale: ChargeExportLocale
}

export interface OwnerIncomeReportRenter {
  name: string
  maskedDocument: string
}

export interface OwnerIncomeReportContract {
  id: string
  code: string
  agencyName: string
  propertyId: string
  propertyTitle: string
  propertyAddress: string | null
  renters: OwnerIncomeReportRenter[]
}

export interface OwnerIncomeReportSource {
  ownerName: string
  contracts: OwnerIncomeReportContract[]
  charges: StoredCharge[]
}

export interface OwnerIncomeReportContractLine {
  contractId: string
  contractCode: string
  renters: OwnerIncomeReportRenter[]
  months: number[]
  total: number
}

export interface OwnerIncomeReportProperty {
  propertyId: string
  propertyTitle: string
  propertyAddress: string | null
  agencyName: string
  contracts: OwnerIncomeReportContractLine[]
  months: number[]
  total: number
}

export interface OwnerIncomeReport {
  year: number
  ownerName: string
  properties: OwnerIncomeReportProperty[]
  months: number[]
  total: number
  administrationFees: number
}

export interface OwnerIncomeReportPdfInput {
  report: OwnerIncomeReport
  locale: ChargeExportLocale
  generatedAt: Date
}

export interface OwnerIncomeReportLabels {
  title: string
  calendarYear: string
  owner: string
  generatedAt: string
  basis: string
  totalReceived: string
  administrationFees: string
  administrationFeesNote: string
  managedBy: string
  contract: string
  renters: string
  month: string
  received: string
  contractTotal: string
  propertyTotal: string
  empty: string
}
