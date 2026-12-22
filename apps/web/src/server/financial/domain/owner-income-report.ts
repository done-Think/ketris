import type { StoredCharge } from '../types/charge-entity'
import type {
  OwnerIncomeReport,
  OwnerIncomeReportContractLine,
  OwnerIncomeReportProperty,
  OwnerIncomeReportSource,
} from '../types/owner-income-report'
import { chargeReceivedAmount } from './owner-statement'

const MONTHS = 12
const toCents = (value: number) => Math.round(value * 100)
const fromCents = (value: number) => value / 100
const emptyMonths = () => Array.from({ length: MONTHS }, () => 0)

function sumMonths(rows: number[][]): number[] {
  return emptyMonths().map((_, index) =>
    fromCents(rows.reduce((sum, row) => sum + toCents(row[index]), 0)),
  )
}

const sumOf = (months: number[]) =>
  fromCents(months.reduce((sum, value) => sum + toCents(value), 0))

function paidInYear(charge: StoredCharge, year: number): charge is StoredCharge & { paidAt: Date } {
  return (
    charge.storedStatus === 'PAID' &&
    charge.paidAt !== null &&
    charge.paidAt.getUTCFullYear() === year
  )
}

export function buildOwnerIncomeReport(
  source: OwnerIncomeReportSource,
  year: number,
): OwnerIncomeReport {
  const lines = new Map<string, OwnerIncomeReportContractLine & { cents: number[] }>()
  for (const contract of source.contracts)
    lines.set(contract.id, {
      contractId: contract.id,
      contractCode: contract.code,
      renters: contract.renters,
      months: [],
      total: 0,
      cents: emptyMonths(),
    })

  for (const charge of source.charges) {
    const line = charge.contractId ? lines.get(charge.contractId) : undefined
    if (!line || !paidInYear(charge, year)) continue
    line.cents[charge.paidAt.getUTCMonth()] += toCents(chargeReceivedAmount(charge))
  }

  const properties = new Map<string, OwnerIncomeReportProperty>()
  for (const contract of source.contracts) {
    const line = lines.get(contract.id)
    if (!line || line.cents.every((value) => value === 0)) continue
    const months = line.cents.map(fromCents)
    const contractLine = {
      contractId: line.contractId,
      contractCode: line.contractCode,
      renters: line.renters,
      months,
      total: sumOf(months),
    }
    const property = properties.get(contract.propertyId)
    if (property) {
      property.contracts.push(contractLine)
      continue
    }
    properties.set(contract.propertyId, {
      propertyId: contract.propertyId,
      propertyTitle: contract.propertyTitle,
      propertyAddress: contract.propertyAddress,
      agencyName: contract.agencyName,
      contracts: [contractLine],
      months: [],
      total: 0,
    })
  }

  const list = [...properties.values()]
    .map((property) => {
      const months = sumMonths(property.contracts.map((contract) => contract.months))
      return { ...property, months, total: sumOf(months) }
    })
    .sort((a, b) => a.propertyTitle.localeCompare(b.propertyTitle, 'pt-BR'))
  const months = list.length ? sumMonths(list.map((property) => property.months)) : emptyMonths()

  return {
    year,
    ownerName: source.ownerName,
    properties: list,
    months,
    total: sumOf(months),
    administrationFees: 0,
  }
}
