import { describe, expect, it } from 'vitest'

import { assertTemporaryDatabaseUrl } from '../temp-database-guard'

const optedIn = { KETRIS_DISPOSABLE_TEST_DB: '1' }

describe('assertTemporaryDatabaseUrl', () => {
  it.each([
    'postgresql://u:p@127.0.0.1:55532/ketris_prepush_0a1b2c3d4e5f?schema=public',
    'postgresql://u:p@localhost:55432/ketris?schema=public',
    'postgresql://u:p@[::1]:5432/ketris_face_check_test_abc123',
  ])('accepts %s on a disposable database', (url) => {
    expect(assertTemporaryDatabaseUrl(url, optedIn)).toBe(url)
  })

  it.each([
    undefined,
    '',
    'not a url',
    'postgresql://u:p@db.example.com:5432/ketris_prepush_abc123',
  ])('refuses %s', (url) => {
    expect(() => assertTemporaryDatabaseUrl(url, optedIn)).toThrow()
  })

  it.each([{}, { KETRIS_DISPOSABLE_TEST_DB: '0' }, { KETRIS_DISPOSABLE_TEST_DB: 'true' }])(
    'refuses a local database without the disposable flag %o',
    (env) => {
      expect(() =>
        assertTemporaryDatabaseUrl('postgresql://u:p@127.0.0.1:55532/ketris_prepush_abc123', env),
      ).toThrow(/KETRIS_DISPOSABLE_TEST_DB=1/)
    },
  )
})
