import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { StoredCharge } from '../types/charge-entity'
import type {
  OwnerStatement,
  OwnerStatementProperty,
  OwnerStatementSource,
  OwnerStatementTotals,
} from '../types/owner-statement'
import { effectiveChargeStatus } from './charge-status'

const toCents = (value: number) => Math.round(value * 100)
const fromCents = (value: number) => value / 100

function sumTotals(items: OwnerStatementTotals[]): OwnerStatementTotals {
  const cents = items.reduce(
    (sum, item) => ({
      rent: sum.rent + toCents(item.rent),
      lateFees: sum.lateFees + toCents(item.lateFees),
      received: sum.received + toCents(item.received),
      open: sum.open + toCents(item.open),
    }),
    { rent: 0, lateFees: 0, received: 0, open: 0 },
  )
  return {
    rent: fromCents(cents.rent),
    lateFees: fromCents(cents.lateFees),
    received: fromCents(cents.received),
    open: fromCents(cents.open),
  }
}

export function chargeReceivedAmount(charge: StoredCharge): number {
  return charge.paidAmounts?.paidAmount ?? charge.amount
}

function receivedCharge(charge: StoredCharge & { paidAt: Date }) {
  const received = chargeReceivedAmount(charge)
  return {
    chargeId: charge.id,
    code: charge.code,
    contractCode: charge.contractCode,
    dueDate: charge.dueDate,
    paidAt: charge.paidAt,
    rent: charge.amount,
    lateFees: fromCents(toCents(received) - toCents(charge.amount)),
    received,
  }
}

const byDueDate = (a: { dueDate: Date }, b: { dueDate: Date }) =>
  a.dueDate.getTime() - b.dueDate.getTime()

function propertyTotals(property: Pick<OwnerStatementProperty, 'received' | 'open'>) {
  return sumTotals([
    ...property.received.map((item) => ({
      rent: item.rent,
      lateFees: item.lateFees,
      received: item.received,
      open: 0,
    })),
    ...property.open.map((item) => ({ rent: 0, lateFees: 0, received: 0, open: item.amount })),
  ])
}

export function buildOwnerStatement(
  source: OwnerStatementSource,
  month: CalendarMonth,
  today: Date,
): OwnerStatement {
  const properties = new Map<string, OwnerStatementProperty>()

  for (const contract of source.contracts) {
    const current = properties.get(contract.propertyId)
    if (current) {
      current.contracts.push({ id: contract.id, code: contract.code })
      continue
    }
    properties.set(contract.propertyId, {
      propertyId: contract.propertyId,
      propertyTitle: contract.propertyTitle,
      propertyAddress: contract.propertyAddress,
      agencyName: contract.agencyName,
      contracts: [{ id: contract.id, code: contract.code }],
      received: [],
      open: [],
      totals: { rent: 0, lateFees: 0, received: 0, open: 0 },
    })
  }

  for (const charge of source.charges) {
    const property = charge.propertyId ? properties.get(charge.propertyId) : undefined
    if (!property) continue
    if (charge.storedStatus === 'PAID' && charge.paidAt) {
      property.received.push(receivedCharge({ ...charge, paidAt: charge.paidAt }))
      continue
    }
    property.open.push({
      chargeId: charge.id,
      code: charge.code,
      contractCode: charge.contractCode,
      dueDate: charge.dueDate,
      amount: charge.amount,
      status: effectiveChargeStatus(charge.storedStatus, charge.dueDate, today),
    })
  }

  const list = [...properties.values()]
    .map((property) => {
      const received = [...property.received].sort(byDueDate)
      const open = [...property.open].sort(byDueDate)
      return { ...property, received, open, totals: propertyTotals({ received, open }) }
    })
    .sort((a, b) => a.propertyTitle.localeCompare(b.propertyTitle, 'pt-BR'))

  return { month, properties: list, totals: sumTotals(list.map((property) => property.totals)) }
}
