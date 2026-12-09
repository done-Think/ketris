import { render, screen } from '@testing-library/react'
import type { Session } from 'next-auth'
import { useSession } from 'next-auth/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Providers } from '@/app/providers'

const routerMock = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))

vi.mock('@/i18n/navigation', async () => ({
  ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
  useRouter: () => routerMock,
}))
vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  usePathname: () => '/pt/dashboard',
}))
vi.mock('@/app/dashboard-notifications', () => ({ useAppDashboardNotifications: () => [] }))

const tenantSession: Session = {
  expires: '2099-01-01T00:00:00.000Z',
  accessToken: 'token-1',
  scope: 'tenant',
  tenantId: 'tenant-1',
  role: 'OWNER',
  user: { id: 'user-1', name: 'Owner', email: 'owner@example.test' },
}

function SessionProbe() {
  const { data, status } = useSession()
  return (
    <span>
      {status}:{data?.tenantId ?? 'none'}
    </span>
  )
}

function sessionRequests(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.filter(([input]) => String(input).includes('/api/auth/session'))
}

describe('Providers with the server session', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  it('starts authenticated with the server session and does not fetch it', async () => {
    render(
      <Providers session={tenantSession}>
        <SessionProbe />
      </Providers>,
    )

    expect(screen.getByText('authenticated:tenant-1')).toBeInTheDocument()
    await Promise.resolve()
    expect(sessionRequests(fetchMock)).toHaveLength(0)
  })

  it('starts unauthenticated without fetching when the server has no session', async () => {
    render(
      <Providers session={null}>
        <SessionProbe />
      </Providers>,
    )

    expect(screen.getByText('unauthenticated:none')).toBeInTheDocument()
    await Promise.resolve()
    expect(sessionRequests(fetchMock)).toHaveLength(0)
  })

  it('opens the auth-unavailable dialog on the first render', () => {
    render(
      <Providers
        session={{
          expires: tenantSession.expires,
          user: tenantSession.user,
          authUnavailable: true,
        }}
      >
        <SessionProbe />
      </Providers>,
    )

    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
