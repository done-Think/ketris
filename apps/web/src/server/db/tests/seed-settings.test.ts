import { describe, expect, it } from 'vitest'
import { readSeedSettings } from '../seed-settings'

describe('seed safety', () => {
  const environment = { PLATFORM_ADMIN_EMAIL: ' Admin@Example.com ' }

  it.each([{ NODE_ENV: 'production' }, { VERCEL_ENV: 'production' }])(
    'rejects production before connecting or writing without explicit opt-in: %j',
    (production) => {
      expect(() => readSeedSettings({ ...environment, ...production })).toThrow(
        'KETRIS_ALLOW_PRODUCTION_SEED=1',
      )
      expect(
        readSeedSettings({ ...environment, ...production, KETRIS_ALLOW_PRODUCTION_SEED: '1' }),
      ).toMatchObject({ email: 'admin@example.com' })
    },
  )

  it.each([undefined, '', ' ', 'invalid'])('rejects missing or invalid email: %s', (email) => {
    expect(() => readSeedSettings({ PLATFORM_ADMIN_EMAIL: email })).toThrow('PLATFORM_ADMIN_EMAIL')
  })
})
