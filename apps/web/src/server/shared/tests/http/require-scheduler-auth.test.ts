import { afterEach, describe, expect, it, vi } from 'vitest'

import { requireSchedulerAuth } from '../../http/require-scheduler-auth'

const secret = 'scheduler-test-secret-with-32-bytes!!'
const options = { secretEnv: 'JOB_TEST_SECRET', notConfiguredCode: 'JOB_NOT_CONFIGURED' }

function call(authorization?: string) {
  return requireSchedulerAuth(
    new Request('http://localhost/job', {
      headers: authorization ? { authorization } : undefined,
    }),
    options,
  )
}

afterEach(() => vi.unstubAllEnvs())

describe('requireSchedulerAuth', () => {
  it('lets a call with the job secret through', () => {
    vi.stubEnv('JOB_TEST_SECRET', secret)
    expect(call(`Bearer ${secret}`)).toBeNull()
  })

  it('refuses a missing, wrong or malformed credential with 401', async () => {
    vi.stubEnv('JOB_TEST_SECRET', secret)
    for (const header of [undefined, 'Bearer wrong', secret, `Basic ${secret}`]) {
      const response = call(header)
      expect(response?.status).toBe(401)
      expect(await response?.json()).toEqual({ error: { code: 'UNAUTHORIZED' } })
      expect(response?.headers.get('Cache-Control')).toBe('private, no-store')
    }
  })

  it('answers 503 with the job code when the secret is missing or shorter than 32 bytes', async () => {
    vi.stubEnv('JOB_TEST_SECRET', '')
    expect(call('Bearer ')?.status).toBe(503)
    vi.stubEnv('JOB_TEST_SECRET', 'short')
    const response = call('Bearer short')
    expect(response?.status).toBe(503)
    expect(await response?.json()).toEqual({ error: { code: 'JOB_NOT_CONFIGURED' } })
  })

  it('never falls back to another job secret such as CRON_SECRET', () => {
    vi.stubEnv('JOB_TEST_SECRET', '')
    vi.stubEnv('CRON_SECRET', secret)
    expect(call(`Bearer ${secret}`)?.status).toBe(503)
  })
})
