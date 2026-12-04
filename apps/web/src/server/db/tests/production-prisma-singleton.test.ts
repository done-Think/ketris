import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@prisma/client', () => ({ PrismaClient: createClient }))
vi.mock('../postgres-adapter', () => ({ createPostgresAdapter: vi.fn() }))

const previousPrisma = globalThis.prisma
const previousRateLimitPrisma = globalThis.rateLimitPrisma

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production')
  globalThis.prisma = undefined
  globalThis.rateLimitPrisma = undefined
  createClient.mockClear()
  createClient.mockImplementation(function () {})
  vi.resetModules()
})

afterEach(() => {
  globalThis.prisma = previousPrisma
  globalThis.rateLimitPrisma = previousRateLimitPrisma
  vi.unstubAllEnvs()
})

describe('production Prisma clients', () => {
  it('reuses the data client when another server bundle loads the module', async () => {
    const first = await import('../prisma')
    vi.resetModules()
    const second = await import('../prisma')
    expect(second.prisma).toBe(first.prisma)
    expect(createClient).toHaveBeenCalledOnce()
  })

  it('reuses the counter client while keeping it separate from the data client', async () => {
    const data = await import('../prisma')
    const first = await import('../rate-limit-prisma')
    vi.resetModules()
    const second = await import('../rate-limit-prisma')
    expect(second.rateLimitPrisma).toBe(first.rateLimitPrisma)
    expect(second.rateLimitPrisma).not.toBe(data.prisma)
    expect(createClient).toHaveBeenCalledTimes(2)
  })
})
