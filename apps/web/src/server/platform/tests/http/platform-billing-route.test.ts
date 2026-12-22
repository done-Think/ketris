// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const execute = vi.hoisted(() => vi.fn())
vi.mock('@server/platform/container', () => ({
  platformContainer: { runPlatformBillingUseCase: { execute } },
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
  execute.mockResolvedValue({ trialsEnded: 1, invoicesCreated: 2 })
})
afterEach(() => vi.unstubAllEnvs())

it('só roda a cobrança com o segredo próprio e o Bearer exato', async () => {
  for (const authorization of [undefined, 'Bearer wrong', secret])
    expect((await GET(request(authorization))).status).toBe(401)
  vi.stubEnv('PLATFORM_BILLING_SECRET', 'short')
  const response = await GET(request('Bearer short'))
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: { code: 'PLATFORM_BILLING_NOT_CONFIGURED' } })
  expect(execute).not.toHaveBeenCalled()
})

it('devolve só as contagens, sem cache', async () => {
  const response = await GET(request(`Bearer ${secret}`))
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toContain('no-store')
  expect(await response.json()).toEqual({ trialsEnded: 1, invoicesCreated: 2 })
})
