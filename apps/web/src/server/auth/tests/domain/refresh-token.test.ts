import { describe, expect, it } from 'vitest'

import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiryDate,
} from '../../domain/refresh-token'

describe('generateRefreshToken', () => {
  it('generates a high-entropy token (128 hex characters)', () => {
    const token = generateRefreshToken()

    expect(token).toMatch(/^[0-9a-f]{128}$/)
  })

  it('generates a different token on each call', () => {
    const a = generateRefreshToken()
    const b = generateRefreshToken()

    expect(a).not.toBe(b)
  })
})

describe('hashRefreshToken', () => {
  it('is deterministic (same input, same hash)', () => {
    expect(hashRefreshToken('abc')).toBe(hashRefreshToken('abc'))
  })

  it('does not return the original value', () => {
    expect(hashRefreshToken('abc')).not.toBe('abc')
  })

  it('produces different hashes for different inputs', () => {
    expect(hashRefreshToken('abc')).not.toBe(hashRefreshToken('xyz'))
  })
})

describe('refreshTokenExpiryDate', () => {
  it('returns a date 30 days after the given reference', () => {
    const now = new Date('2026-01-01T00:00:00.000Z')

    const expiry = refreshTokenExpiryDate(now)

    expect(expiry.toISOString()).toBe('2026-01-31T00:00:00.000Z')
  })
})
