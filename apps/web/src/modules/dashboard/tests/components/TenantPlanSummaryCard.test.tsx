import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-20T15:00:00.000Z'))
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
        accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10', monthlyPrice: 99.99 },
      })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the plan of the account type with its price, status and change action', async () => {
    renderWithProviders(<TenantPlanSummaryCard />)

    const card = await screen.findByRole('region', { name: 'Meu plano' })
    expect(card).toHaveTextContent('Corretor')
    expect(card).toHaveTextContent('99,99/mês')
    expect(await screen.findByText('Ativo até 10/04/2027')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alterar' })).toHaveAttribute('href', '/dashboard/plan')
  })

  it.each([
    ['2027-03-25', 'Ativo até 25/03/2027'],
    ['2027-03-19', 'Vencido em 19/03/2027'],
  ])('shows the status of the access until %s', async (accessUntil, label) => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil },
    })

    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText(label)).toBeInTheDocument()
  })

  it.each([
    [false, 'Em teste', 'Você está no teste grátis'],
    [true, 'Vencido em 10/12/2026', 'Seu teste grátis terminou'],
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

  it('suspended tenant with a future accessUntil shows no expired date', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10' },
    })
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: {
        trialEndsAt: null,
        trialExpired: false,
        suspended: true,
        accessUntil: '2027-04-10',
      },
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Vencido')).toBeInTheDocument()
    expect(screen.queryByText(/10\/04\/2027/)).not.toBeInTheDocument()
  })

  it('trial-expired account shows the trial-ended text, not the access-expired text', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: apiTrialSubscription,
    })
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: apiExpiredTrialAccess,
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText(/Seu teste grátis terminou em 10\/12\/2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Seu acesso venceu/)).not.toBeInTheDocument()
  })

  it('shows the access-expired text with the date once the access date passed', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-03-10', hasAccess: false },
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText(/Seu acesso venceu em 10\/03\/2027/)).toBeInTheDocument()
    expect(screen.getByText('Vencido em 10/03/2027')).toBeInTheDocument()
  })

  it('shows the overdue chip for an overdue account', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: apiTrialSubscription,
    })
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Vencido')).toBeInTheDocument()
  })

  it('shows the pending charge with its value and due date next to the pay button', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: {
        ...apiTrialSubscription,
        accessUntil: '2027-03-25',
        pendingPaymentId: 'pay_1',
        pendingValue: 99.9,
        pendingDueDate: '2027-03-25',
      },
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Seu plano: R$ 99,90, vence em 25/03/2027')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeInTheDocument()
  })

  it('offers to pay 1 month while the access is valid', async () => {
    renderWithProviders(<TenantPlanSummaryCard />)

    expect(await screen.findByText('Ativo até 10/04/2027')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeEnabled()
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
    expect(screen.queryByRole('button', { name: 'Pagar 1 mês' })).not.toBeInTheDocument()
  })

  it('opens the payment window from the pay button', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: apiTrialSubscription,
    })
    renderWithProviders(<TenantPlanSummaryCard />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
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
