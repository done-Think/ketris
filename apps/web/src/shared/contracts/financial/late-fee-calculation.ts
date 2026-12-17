import type {
  LateFeeCalculation,
  LateFeeCalculationInput,
  LateFeeWaivers,
} from './late-fee-calculation.types'

const DAY_MS = 86_400_000
const INTEREST_MONTH_DAYS = 30n
const RATE_SCALE = 10_000n

function cents(value: number): bigint {
  return BigInt(Math.round(value * 100))
}

function basisPoints(rate: number): bigint {
  return BigInt(Math.round(rate * 100))
}

function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n)
}

function reais(value: bigint): number {
  return Number(value) / 100
}

export function lateDays(dueDate: string, referenceDate: string): number {
  const difference =
    (Date.parse(`${referenceDate.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`)) /
    DAY_MS
  return Math.max(0, Math.round(difference))
}

export function calculateLateFees(input: LateFeeCalculationInput): LateFeeCalculation {
  const daysLate = lateDays(input.dueDate, input.referenceDate)
  const amount = cents(input.amount)
  const lateFee =
    daysLate > 0 ? divideHalfUp(amount * basisPoints(input.lateFeeRate), RATE_SCALE) : 0n
  const interest =
    daysLate > 0
      ? divideHalfUp(
          amount * basisPoints(input.monthlyInterestRate) * BigInt(daysLate),
          RATE_SCALE * INTEREST_MONTH_DAYS,
        )
      : 0n

  return {
    daysLate,
    lateFee: reais(lateFee),
    interest: reais(interest),
    total: reais(amount + lateFee + interest),
  }
}

export function withoutWaivedFees(
  fees: LateFeeCalculation,
  amount: number,
  waivers: LateFeeWaivers,
): LateFeeCalculation {
  const lateFee = waivers.lateFee ? 0n : cents(fees.lateFee)
  const interest = waivers.interest ? 0n : cents(fees.interest)
  return {
    ...fees,
    lateFee: reais(lateFee),
    interest: reais(interest),
    total: reais(cents(amount) + lateFee + interest),
  }
}
