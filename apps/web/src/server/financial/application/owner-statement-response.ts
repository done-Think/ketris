import type { OwnerStatement } from '../types/owner-statement'

const calendarDay = (date: Date) => date.toISOString().slice(0, 10)

export function toOwnerStatementResponse(statement: OwnerStatement) {
  return {
    month: `${statement.month.year}-${String(statement.month.month + 1).padStart(2, '0')}`,
    properties: statement.properties.map((property) => ({
      ...property,
      received: property.received.map((charge) => ({
        ...charge,
        dueDate: calendarDay(charge.dueDate),
        paidAt: calendarDay(charge.paidAt),
      })),
      open: property.open.map((charge) => ({ ...charge, dueDate: calendarDay(charge.dueDate) })),
    })),
    totals: statement.totals,
  }
}
