import type { UserRole } from '@server/auth/domain/user.entity'
import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { ChargeStatus } from './charge'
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
