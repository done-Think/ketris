// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

const getServerSession = vi.fn()
const authOptions = { providers: [] }

vi.mock('next-auth', () => ({ getServerSession }))
vi.mock('@server/auth/session/auth-options', () => ({ authOptions }))
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T extends () => unknown>(load: T) => {
    let result: ReturnType<T> | undefined
    return () => (result ??= load() as ReturnType<T>)
  },
}))

const { getRequestSession } = await import('@server/auth/session/get-request-session')

describe('getRequestSession', () => {
  it('reads the session with the auth options once for every caller in a request', async () => {
    const session = { scope: 'tenant', user: { id: 'user-1' } }
    getServerSession.mockResolvedValue(session)

    const [layout, guard] = await Promise.all([getRequestSession(), getRequestSession()])

    expect(layout).toBe(session)
    expect(guard).toBe(session)
    expect(getServerSession).toHaveBeenCalledTimes(1)
    expect(getServerSession).toHaveBeenCalledWith(authOptions)
  })
})
