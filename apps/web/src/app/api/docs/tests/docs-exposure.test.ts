// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GET as getAsset } from '../assets/[...path]/route'
import { GET as getDocument } from '../openapi.json/route'
import { GET as getDocs } from '../route'

const request = (path: string) => new Request(`http://localhost${path}`)
const routes = [
  ['/api/docs', () => getDocs(request('/api/docs'))],
  ['/api/docs/openapi.json', () => getDocument(request('/api/docs/openapi.json'))],
  [
    '/api/docs/assets/swagger-ui.css',
    () =>
      getAsset(request('/api/docs/assets/swagger-ui.css'), {
        params: Promise.resolve({ path: ['swagger-ui.css'] }),
      }),
  ],
] as const

afterEach(() => vi.unstubAllEnvs())

describe('API documentation exposure', () => {
  it.each(routes)('answers 404 for %s in production', async (_, call) => {
    vi.stubEnv('NEXT_PUBLIC_ENV', 'production')
    vi.stubEnv('VERCEL_ENV', 'production')

    const response = await call()

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } })
  })

  it.each([
    ['development', ''],
    ['staging', ''],
    ['production', 'preview'],
  ])('keeps the documentation open for %s %s', async (environment, vercelEnvironment) => {
    vi.stubEnv('NEXT_PUBLIC_ENV', environment)
    vi.stubEnv('VERCEL_ENV', vercelEnvironment)

    for (const [, call] of routes) expect((await call()).status).toBe(200)
  })

  it('serves the Swagger UI and the generated contract outside production', async () => {
    vi.stubEnv('NEXT_PUBLIC_ENV', 'development')

    expect(await (await getDocs(request('/api/docs'))).text()).toContain('swagger-ui')
    expect((await (await getDocument(request('/api/docs/openapi.json'))).json()).openapi).toMatch(
      /^3\./,
    )
  })
})
