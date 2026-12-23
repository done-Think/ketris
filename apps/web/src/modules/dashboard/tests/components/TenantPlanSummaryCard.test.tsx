import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TenantPlanSummaryCard } from '../../components/TenantPlanSummaryCard'
import { dashboardService } from '../../services/dashboard-service'
import { apiExpiredTrialAccess, apiTenantPlan, apiTrialSubscription } from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: {
    getTenantPlan: vi.fn(),
    getTenantAccess: vi.fn(),
    getTenantSubscription: vi.fn(),
    startTenantSubscription: vi.fn(),
  },
}))

function mockSession(role: 'OWNER' | 'AGENT', accountType: 'INDIVIDUAL' | 'BROKER' | 'AGENCY') {
  vi.mocked(useSession).mockReturnValue({
    data: { tenantId: 'tenant-1', role, accountType, user: { id: 'user-1' } },
    status: 'authenticated',
    update: vi.fn(),
  } as unknown as ReturnType<typeof useSession>)
}

describe('TenantPlanSummaryCard', () => {
  beforeEach(() => {
    mockSession('OWNER', 'BROKER')
    vi.mocked(dashboardService.getTenantPlan)
      .mockReset()
      .mockResolvedValue({
        plan: {
          ...apiTenantPlan,
          accountType: 'BROKER',
          monthlyPrice: 99.99,
          monthlyCharge: null,
        },
      })
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({
        access: { trialEndsAt: null, trialExpired: false, suspended: false, accessUntil: null },
      })
    vi.mocked(dashboardService.getTenantSubscription)
      .mockReset()
      .mockResolvedValue({
        accessPlan: { ...apiTrialSubscription, accessUntil: '2027-01-17' },
      })
  })

  it('shows the plan of the account type with its price, status and change action', async () => {
    renderWithProviders(<TenantPlanSummaryCard />)

    const card = await screen.findByRole('region', { name: 'Meu plano' })
    expect(card).toHaveTextContent('Corretor')
    expect(card).toHaveTextContent('99,99/mês')
    expect(await screen.findByText('Ativo')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alterar' })).toHaveAttribute('href', '/dashboard/plan')
  })

  it.each([
    [{ pendingPaymentId: 'pay_1' }, 'Pendente'],
    [{ pendingPaymentId: null }, 'Offline'],
  ])('shows the status of the subscription %o', async (state, label) => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, ...state },
    })

    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText(label)).toBeInTheDocument()
  })

  it.each([
    [false, 'Em teste', 'Você está no teste grátis'],
    [true, 'Offline', 'Seu teste grátis terminou'],
  ])('shows the free trial with trialExpired=%s', async (trialExpired, label, heading) => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: apiTrialSubscription,
    })
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { ...apiExpiredTrialAccess, trialExpired },
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText(label)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  })

  it('shows the overdue chip for an overdue account', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Atrasada')).toBeInTheDocument()
  })

  it('offers no activation when the plan is active', async () => {
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Ativo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ativar' })).not.toBeInTheDocument()
  })

  it('offers no activation to a billing-exempt account', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
      plan: { ...apiTenantPlan, billingExempt: true },
    })
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: apiTrialSubscription,
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Isenta')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ativar' })).not.toBeInTheDocument()
  })

  it('opens the activation window when the plan is not active', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: apiTrialSubscription,
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    await userEvent.click(await screen.findByRole('button', { name: 'Ativar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    expect(within(dialog).getByRole('button', { name: 'Pagar com Pix' })).toBeVisible()
  })

  it('stays hidden for a broker of an agency', () => {
    mockSession('AGENT', 'AGENCY')

    renderWithProviders(<TenantPlanSummaryCard />)

    expect(screen.queryByRole('region', { name: 'Meu plano' })).not.toBeInTheDocument()
    expect(dashboardService.getTenantPlan).not.toHaveBeenCalled()
    expect(dashboardService.getTenantSubscription).not.toHaveBeenCalled()
  })
})
