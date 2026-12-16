import { describe, expect, it, vi } from 'vitest'

const getServerSessionMock = vi.fn()
const redirectMock = vi.fn(() => {
  throw new Error('NEXT_REDIRECT')
})

vi.mock('@server/auth/session/get-request-session', async () => ({
  getRequestSession: (await import('next-auth')).getServerSession,
}))
vi.mock('next-auth', () => ({
  getServerSession: getServerSessionMock,
}))

vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  redirect: redirectMock,
}))

async function getRequirePlatformSession() {
  const { requirePlatformSession } = await import('../require-platform-session')
  return requirePlatformSession
}

describe('requirePlatformSession', () => {
  it('returns the session when the user is authenticated with the platform scope', async () => {
    const session = { scope: 'platform' }
    getServerSessionMock.mockResolvedValueOnce(session)

    const requirePlatformSession = await getRequirePlatformSession()
    const result = await requirePlatformSession('pt-BR')

    expect(result).toBe(session)
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('redirects to /platform/login when there is no session', async () => {
    getServerSessionMock.mockResolvedValueOnce(null)

    const requirePlatformSession = await getRequirePlatformSession()

    await expect(requirePlatformSession('pt-BR')).rejects.toThrow('NEXT_REDIRECT')
    expect(redirectMock).toHaveBeenCalledWith('/pt/platform/login')
  })

  it('redirects to /platform/login when the session belongs to a tenant (not platform)', async () => {
    getServerSessionMock.mockResolvedValueOnce({ scope: 'tenant', tenantId: 't1', role: 'OWNER' })

    const requirePlatformSession = await getRequirePlatformSession()

    await expect(requirePlatformSession('pt-BR')).rejects.toThrow('NEXT_REDIRECT')
    expect(redirectMock).toHaveBeenCalledWith('/pt/platform/login')
  })
  it('signals temporary unavailability instead of returning authority or redirecting to login', async () => {
    getServerSessionMock.mockResolvedValueOnce({ authUnavailable: true })
    const requireSession = await getRequirePlatformSession()
    await expect(requireSession('pt-BR')).rejects.toMatchObject({
      status: 503,
      code: 'AUTH_UNAVAILABLE',
    })
  })
})
