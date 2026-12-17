import { describe, expect, it } from 'vitest'

import {
  createOptionalRateTextSchemas,
  createRequiredRateTextSchemas,
  parseRateText,
  rateToText,
} from '../../schemas/late-fee-rate-schema'

const required = createRequiredRateTextSchemas((key) => key)
const optional = createOptionalRateTextSchemas((key) => key)

function firstMessage(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? null : result.error?.issues[0]?.message
}

describe('parseRateText', () => {
  it.each([
    ['2', 2],
    ['2,5', 2.5],
    ['2.5', 2.5],
    [' 0,33 ', 0.33],
    ['0', 0],
  ])('reads %s as %s', (text, rate) => {
    expect(parseRateText(text)).toBe(rate)
  })

  it('reads an empty text as no rate', () => {
    expect(parseRateText('   ')).toBeNull()
  })

  it.each(['abc', '2,555', '-1', '1e2', '2,', ',5'])('rejects %s', (text) => {
    expect(parseRateText(text)).toBeNaN()
  })
})

describe('rateToText', () => {
  it('writes the rate with the decimal separator of the locale', () => {
    expect(rateToText(2.5, 'pt-BR')).toBe('2,5')
    expect(rateToText(2.5, 'en-US')).toBe('2.5')
    expect(rateToText(0, 'pt-BR')).toBe('0')
  })

  it('writes no rate as an empty text', () => {
    expect(rateToText(null, 'pt-BR')).toBe('')
  })
})

describe('rate text schemas', () => {
  it('accepts the limits of each rate', () => {
    expect(required.lateFeeRate.safeParse('20').success).toBe(true)
    expect(required.monthlyInterestRate.safeParse('10').success).toBe(true)
  })

  it('rejects a rate above the limit with the message of that rate', () => {
    expect(firstMessage(required.lateFeeRate.safeParse('20,01'))).toBe('lateFeeRateTooHigh')
    expect(firstMessage(required.monthlyInterestRate.safeParse('10,5'))).toBe(
      'monthlyInterestRateTooHigh',
    )
  })

  it('rejects a text that is not a rate', () => {
    expect(firstMessage(required.lateFeeRate.safeParse('2%'))).toBe('rateInvalid')
  })

  it('asks for the rate only when it is required', () => {
    expect(firstMessage(required.lateFeeRate.safeParse(''))).toBe('rateRequired')
    expect(optional.lateFeeRate.safeParse('').success).toBe(true)
  })
})
