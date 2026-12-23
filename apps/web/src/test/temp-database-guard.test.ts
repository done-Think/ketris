import { describe, expect, it } from 'vitest'

import { assertTemporaryDatabaseUrl } from './temp-database-guard'

describe('assertTemporaryDatabaseUrl', () => {
  it.each([
    'postgresql://u:p@127.0.0.1:55532/ketris_prepush_0a1b2c3d4e5f?schema=public',
    'postgresql://u:p@localhost:5432/ketris_prepush_abc123',
    'postgresql://u:p@[::1]:5432/ketris_prepush_abc123',
  ])('accepts %s', (url) => {
    expect(assertTemporaryDatabaseUrl(url)).toBe(url)
  })

  it.each([
    undefined,
    '',
    'not a url',
    'postgresql://u:p@127.0.0.1:55532/ketris',
    'postgresql://u:p@127.0.0.1:55532/ketris_subscription_test',
    'postgresql://u:p@db.example.com:5432/ketris_prepush_abc123',
    'postgresql://u:p@127.0.0.1:55532/ketris_prepush_xyz',
  ])('refuses %s', (url) => {
    expect(() => assertTemporaryDatabaseUrl(url)).toThrow()
  })
})
