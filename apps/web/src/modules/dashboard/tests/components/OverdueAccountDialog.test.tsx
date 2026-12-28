import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OverdueAccountDialog } from '../../components/OverdueAccountDialog'
import { dashboardService } from '../../services/dashboard-service'
import { apiTenantPlan } from '../fixtures/dashboard'
import { LogoutToMarketplaceContext } from '@shared/lib/auth/logout-to-marketplace-context'
import { renderWithProviders } from '@/test/render'

const mocks = vi.hoisted(() => ({ pathname: '/dashboard', role: 'OWNER' }))

vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { scope: 'tenant', tenantId: 'tenant-1', role: mocks.role, user: { id: 'user-1' } },
  }),
}))
vi.mock('@/i18n/navigation', async () => {
  const React = await import('react')
  return {
    usePathname: () => mocks.pathname,
    Link: React.forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement>>(
      function MockLocalizedLink(props, ref) {
        return React.createElement('a', { ...props, ref })
      },
    ),
  }
})
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getTenantAccess: vi.fn(), getTenantPlan: vi.fn() },
}))

async function expectNoDialog() {
  await waitFor(() => expect(dashboardService.getTenantAccess).toHaveBeenCalled())
  await expect(screen.findByRole('dialog', {}, { timeout: 300 })).rejects.toThrow()
}

const overdueAccess = { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null }
const expiredAccess = { ...overdueAccess, accessUntil: '2027-03-10' }

describe('OverdueAccountDialog', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    mocks.pathname = '/dashboard'
    mocks.role = 'OWNER'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-20T15:00:00.000Z'))
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: overdueAccess })
    vi.mocked(dashboardService.getTenantPlan).mockReset().mockResolvedValue({ plan: apiTenantPlan })
  })

  it('shows "Seu acesso venceu em 10/03/2027" and "Pagar 1 mês" for the owner', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({ access: expiredAccess })
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByText(/Seu acesso venceu em 10\/03\/2027/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pagar 1 mês' })).toHaveAttribute(
      'href',
      '/dashboard/plan',
    )
  })

  it('agent still sees the contact-the-owner text', async () => {
    mocks.role = 'AGENT'
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({ access: expiredAccess })
    renderWithProviders(<OverdueAccountDialog />)

    expect(
      await screen.findByText(
        /O acesso da conta venceu. Fale com o dono da conta para liberar o acesso./,
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Seu acesso venceu em/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pagar 1 mês' })).not.toBeInTheDocument()
  })

  it('manual SUSPENDED without accessUntil keeps the current overdue text', async () => {
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByText(/O pagamento da sua conta está atrasado/)).toBeInTheDocument()
    expect(screen.queryByText(/Seu acesso venceu em/)).not.toBeInTheDocument()
  })

  it('manual SUSPENDED with a future accessUntil shows no expired date', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { ...overdueAccess, accessUntil: '2027-05-10' },
    })
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByText(/O pagamento da sua conta está atrasado/)).toBeInTheDocument()
    expect(screen.queryByText(/venceu em/)).not.toBeInTheDocument()
    expect(screen.queryByText(/10\/05\/2027/)).not.toBeInTheDocument()
  })

  it('covers every dashboard screen of an overdue owner with the payment notice', async () => {
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByRole('dialog', { name: 'Acesso vencido' })).toBeVisible()
    expect(screen.getByText(/O pagamento da sua conta está atrasado/)).toBeInTheDocument()
    expect(await screen.findByText('Pessoa física')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pagar 1 mês' })).toHaveAttribute(
      'href',
      '/dashboard/plan',
    )
    expect(screen.queryByRole('button', { name: /fechar/i })).not.toBeInTheDocument()
  })

  it('stays hidden on /dashboard/plan', async () => {
    mocks.pathname = '/dashboard/plan'
    renderWithProviders(<OverdueAccountDialog />)

    await expectNoDialog()
  })

  it.each(['OWNER', 'AGENT'])('stays hidden on /dashboard/profile for the %s', async (role) => {
    mocks.pathname = '/dashboard/profile'
    mocks.role = role
    renderWithProviders(<OverdueAccountDialog />)

    await expectNoDialog()
  })

  it.each(['OWNER', 'AGENT'])('offers the profile page to the %s', async (role) => {
    mocks.role = role
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByRole('link', { name: 'Meu perfil' })).toHaveAttribute(
      'href',
      '/dashboard/profile',
    )
  })

  it('keeps covering /dashboard/plan for the broker, who cannot pay', async () => {
    mocks.pathname = '/dashboard/plan'
    mocks.role = 'AGENT'
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByRole('dialog', { name: 'Acesso vencido' })).toBeVisible()
  })

  it('asks the broker to talk to the owner without fetching the plan', async () => {
    mocks.role = 'AGENT'
    renderWithProviders(<OverdueAccountDialog />)

    expect(await screen.findByRole('dialog', { name: 'Acesso vencido' })).toBeVisible()
    expect(
      screen.getByText(/O acesso da conta venceu. Fale com o dono da conta para liberar o acesso./),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pagar 1 mês' })).not.toBeInTheDocument()
    expect(dashboardService.getTenantPlan).not.toHaveBeenCalled()
  })

  it('offers the profile in place of the marketplace, and the sign out', async () => {
    const logout = vi.fn().mockResolvedValue(undefined)
    renderWithProviders(
      <LogoutToMarketplaceContext.Provider value={logout}>
        <OverdueAccountDialog />
      </LogoutToMarketplaceContext.Provider>,
    )

    expect(await screen.findByRole('link', { name: 'Meu perfil' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Meu perfil' })).toHaveLength(1)
    expect(
      screen.queryByRole('link', { name: 'Voltar para o marketplace' }),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['active', { trialEndsAt: null, trialExpired: false, suspended: false, accessUntil: null }],
    [
      'trial',
      {
        trialEndsAt: '2026-12-25T15:00:00.000Z',
        trialExpired: false,
        suspended: false,
        accessUntil: null,
      },
    ],
  ])('does not appear for an %s account', async (_label, access) => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({ access })
    renderWithProviders(<OverdueAccountDialog />)

    await expectNoDialog()
  })
})
