import { describe, expect, it, vi } from 'vitest'

const { init } = vi.hoisted(() => ({ init: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ init }))

describe('server Sentry configuration', () => {
  it('does not attach local variable values to server error events', async () => {
    await import('@/sentry.server.config')

    expect(init).toHaveBeenCalledTimes(1)
    expect(init.mock.calls[0][0].includeLocalVariables).not.toBe(true)
  })
})
