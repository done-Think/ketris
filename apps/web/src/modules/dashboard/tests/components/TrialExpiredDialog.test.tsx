import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TrialExpiredDialog } from '../../components/TrialExpiredDialog'
import { dashboardService } from '../../services/dashboard-service'
import { apiExpiredTrialAccess, apiTenantPlan } from '../fixtures/dashboard'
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

describe('TrialExpiredDialog', () => {
  beforeEach(() => {
    mocks.pathname = '/dashboard'
    mocks.role = 'OWNER'
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: apiExpiredTrialAccess })
    vi.mocked(dashboardService.getTenantPlan).mockReset().mockResolvedValue({ plan: apiTenantPlan })
  })

  it('blocks the owner with the account plan and the path to activate it', async () => {
    renderWithProviders(<TrialExpiredDialog />)

    expect(await screen.findByRole('dialog', { name: 'Seu teste grátis terminou' })).toBeVisible()
    expect(screen.getByText(/O teste de 7 dias terminou em 10\/12\/2026/)).toBeInTheDocument()
    expect(await screen.findByText('Pessoa física')).toBeInTheDocument()
    expect(screen.getByText('Mensalidade do plano').nextElementSibling).toHaveTextContent('49,99')
    expect(screen.getByText('Imóvel extra').nextElementSibling).toHaveTextContent('Não permitido')
    expect(screen.getByText('Imóveis').nextElementSibling).toHaveTextContent('2 de 2')
    expect(screen.getByRole('progressbar', { name: 'Imóveis' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
    expect(screen.queryByText('Extras este mês')).not.toBeInTheDocument()
    expect(screen.getByText(/continuam salvos/)).toBeVisible()
    expect(screen.getByRole('link', { name: 'Ativar meu plano' })).toHaveAttribute(
      'href',
      '/dashboard/plan',
    )
    expect(screen.getByRole('link', { name: 'Meu perfil' })).toHaveAttribute(
      'href',
      '/dashboard/profile',
    )
  })

  it('shows the monthly fee with the brokers beyond the included ones', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
      plan: {
        ...apiTenantPlan,
        accountType: 'AGENCY',
        monthlyPrice: 199.99,
        extraUnitPrice: 19.99,
        capacity: {
          usageUnit: 'BROKERS',
          used: 12,
          includedUnits: 10,
          remainingUnits: 0,
          blocksOverage: false,
          state: 'LIMIT_REACHED',
        },
        monthlyCharge: {
          usageUnit: 'BROKERS',
          usage: 12,
          includedUnits: 10,
          extraUnits: 2,
          basePrice: 199.99,
          extraAmount: 39.98,
          total: 239.97,
        },
      },
    })
    renderWithProviders(<TrialExpiredDialog />)

    expect(await screen.findByText('Imobiliária')).toBeInTheDocument()
    expect(screen.getByText(/239,97/)).toBeInTheDocument()
    expect(screen.getByText('Corretor extra').nextElementSibling).toHaveTextContent('19,99 cada')
    expect(screen.getByText('Extras este mês').nextElementSibling).toHaveTextContent('2 × R$')
    expect(screen.getByText('Corretores').nextElementSibling).toHaveTextContent('12 de 10')
  })

  it('asks the broker to talk to the owner, without fetching the plan', async () => {
    mocks.role = 'AGENT'
    renderWithProviders(<TrialExpiredDialog />)

    expect(await screen.findByText(/Peça ao dono da conta para ativar o plano/)).toBeVisible()
    expect(screen.getByText('Quem pode ativar')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Ativar meu plano' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Meu perfil' })).toBeVisible()
    expect(dashboardService.getTenantPlan).not.toHaveBeenCalled()
  })

  it('lets the person sign out from the dialog', async () => {
    const logout = vi.fn().mockResolvedValue(undefined)
    renderWithProviders(
      <LogoutToMarketplaceContext.Provider value={logout}>
        <TrialExpiredDialog />
      </LogoutToMarketplaceContext.Provider>,
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Sair' }))

    expect(logout).toHaveBeenCalledTimes(1)
  })

  it.each(['/dashboard/plan', '/dashboard/profile', '/dashboard/profile/security'])(
    'allows the %s screen to activate the plan and edit the profile',
    async (pathname) => {
      mocks.pathname = pathname
      renderWithProviders(<TrialExpiredDialog />)

      await waitFor(() => expect(dashboardService.getTenantAccess).toHaveBeenCalled())
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    },
  )

  it('does not appear while the trial is running', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: {
        trialEndsAt: '2026-12-25T15:00:00.000Z',
        trialExpired: false,
        suspended: false,
        accessUntil: null,
      },
    })
    renderWithProviders(<TrialExpiredDialog />)

    await waitFor(() => expect(dashboardService.getTenantAccess).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not query access for users outside the account dashboard', () => {
    mocks.role = 'RENTER'
    renderWithProviders(<TrialExpiredDialog />)

    expect(dashboardService.getTenantAccess).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
