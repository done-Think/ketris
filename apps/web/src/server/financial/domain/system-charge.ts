import { ChargeInvalidSystemChargeError } from './errors'

const MAX_AMOUNT_IN_CENTS = 999_999_999_999n

function amountInCents(amount: string): bigint | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim())
  if (!match) return null
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
}

function isCalendarDate(date: Date) {
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  )
}

/** Same limits as a manual charge (charge-input.schema): positive cents and a calendar date. */
export function assertValidSystemCharge(charge: { amount: string; dueDate: Date }) {
  const cents = amountInCents(charge.amount)
  if (
    cents === null ||
    cents <= 0n ||
    cents > MAX_AMOUNT_IN_CENTS ||
    !isCalendarDate(charge.dueDate)
  )
    throw new ChargeInvalidSystemChargeError()
}
