import { render, screen } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { usePathname } from 'next/navigation'
import {
  AuthAvailabilityBoundary,
  isPublicMarketplacePath,
} from '@shared/components/layout/AuthAvailabilityBoundary'

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: vi.fn() }))
vi.mock('@shared/components/layout/AuthenticationUnavailable', () => ({
  AuthenticationUnavailable: () => <p>Autenticação temporariamente indisponível</p>,
}))

function unavailableAt(pathname: string) {
  vi.mocked(usePathname).mockReturnValue(pathname as never)
  vi.mocked(useSession).mockReturnValue({
    data: { authUnavailable: true },
    status: 'authenticated',
  } as never)
  render(
    <AuthAvailabilityBoundary>
      <p>conteúdo</p>
    </AuthAvailabilityBoundary>,
  )
}

describe('AuthAvailabilityBoundary', () => {
  beforeEach(() => vi.clearAllMocks())

  it('does not block the public home when the session check is down', () => {
    unavailableAt('/pt')
    expect(screen.getByText('conteúdo')).toBeVisible()
    expect(screen.queryByText('Autenticação temporariamente indisponível')).toBeNull()
  })

  it('does not block public listings and profiles', () => {
    for (const path of [
      '/pt',
      '/pt/imoveis',
      '/pt/imoveis/abc',
      '/en/properties/abc',
      '/es/inmuebles',
      '/pt/@maria',
      '/pt/privacy',
    ]) {
      expect(isPublicMarketplacePath(path)).toBe(true)
    }
  })

  it('still blocks the dashboard when the session check is down', () => {
    unavailableAt('/pt/dashboard')
    expect(screen.getByText('Autenticação temporariamente indisponível')).toBeInTheDocument()
  })

  it('keeps blocking pages that need the session, such as favorites', () => {
    expect(isPublicMarketplacePath('/pt/favoritos')).toBe(false)
    expect(isPublicMarketplacePath('/pt/dashboard')).toBe(false)
    expect(isPublicMarketplacePath('/pt/public-profile/edit-preview')).toBe(false)
  })
})
