// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const execute = vi.hoisted(() => vi.fn())
vi.mock('@server/platform/container', () => ({
  platformContainer: { runAccessBillingUseCase: { execute } },
}))
import { GET } from '../../../../app/api/internal/platform/billing/route'

const secret = 'test-platform-billing-secret-at-least-32-bytes'
function request(authorization?: string) {
  return new NextRequest('https://app.test/api/internal/platform/billing', {
    headers: authorization ? { authorization } : {},
  })
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('PLATFORM_BILLING_SECRET', secret)
  execute.mockResolvedValue({ chargesCreated: 2, chargesCanceled: 1, emailsSent: 2 })
})
afterEach(() => vi.unstubAllEnvs())

it('runs billing only with its own secret and the exact Bearer', async () => {
  for (const authorization of [undefined, 'Bearer wrong', secret])
    expect((await GET(request(authorization))).status).toBe(401)
  vi.stubEnv('PLATFORM_BILLING_SECRET', 'short')
  const response = await GET(request('Bearer short'))
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: { code: 'PLATFORM_BILLING_NOT_CONFIGURED' } })
  expect(execute).not.toHaveBeenCalled()
})

it('returns only the counts, without cache', async () => {
  const response = await GET(request(`Bearer ${secret}`))
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toContain('no-store')
  expect(await response.json()).toEqual({ chargesCreated: 2, chargesCanceled: 1, emailsSent: 2 })
})
