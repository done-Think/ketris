import { describe, expect, it, vi } from 'vitest'

const { init } = vi.hoisted(() => ({ init: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ init }))

describe('server Sentry configuration', () => {
  it('does not attach local variable values or default PII to server error events', async () => {
    await import('@/sentry.server.config')

    expect(init).toHaveBeenCalledTimes(1)
    const options = init.mock.calls[0][0]
    expect(options.includeLocalVariables).toBe(false)
    expect(options.sendDefaultPii).toBe(false)
  })

  it('scrubs a simulated login failure before it is sent', async () => {
    await import('@/sentry.server.config')
    const { beforeSend } = init.mock.calls[0][0]

    const event = {
      message: 'Login failed for maria@example.com',
      exception: {
        values: [
          {
            type: 'Error',
            stacktrace: {
              frames: [
                { function: 'login', vars: { password: 'S3nha-secreta', cpf: '123.456.789-09' } },
              ],
            },
          },
        ],
      },
      extra: { token: 'abc', input: { email: 'maria@example.com', password: 'S3nha-secreta' } },
      request: { headers: { authorization: 'Bearer abc.def.ghi', cookie: 'sid=1' } },
    }

    const serialized = JSON.stringify(beforeSend(event, {}))
    for (const secret of ['S3nha-secreta', '123.456.789-09', 'maria@example.com', 'abc.def.ghi'])
      expect(serialized).not.toContain(secret)
    expect(serialized).toContain('Login failed for')
    expect(serialized).toContain('[Filtered]')
  })
})
