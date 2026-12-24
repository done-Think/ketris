import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TenantPlanPage } from '../../components/TenantPlanPage'
import { dashboardService } from '../../services/dashboard-service'
import {
  apiExpiredTrialAccess,
  apiSubscriptionCardCheckout,
  apiSubscriptionPix,
  apiTenantPlan,
  apiTenantPlanOptions,
  apiTrialSubscription,
} from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1', role: 'OWNER', user: { id: 'owner-1' } } }),
}))
vi.mock('@shared/components/layout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/components/layout')>()),
  DashboardNotificationsButton: () => null,
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: {
    getTenantPlan: vi.fn(),
    getTenantAccess: vi.fn(),
    getTenantPlanOptions: vi.fn(),
    getTenantSubscription: vi.fn(),
    startTenantSubscription: vi.fn(),
  },
}))
const { searchParams } = vi.hoisted(() => ({ searchParams: { current: new URLSearchParams() } }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => searchParams.current,
}))

function fieldValue(label: string) {
  return screen.getByText(label).nextElementSibling
}

describe('TenantPlanPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-20T15:00:00.000Z'))
    vi.mocked(dashboardService.getTenantPlan).mockReset().mockResolvedValue({ plan: apiTenantPlan })
    vi.mocked(dashboardService.getTenantPlanOptions)
      .mockReset()
      .mockResolvedValue({ plans: apiTenantPlanOptions })
    vi.mocked(dashboardService.getTenantSubscription)
      .mockReset()
      .mockResolvedValue({ accessPlan: apiTrialSubscription })
    vi.mocked(dashboardService.startTenantSubscription).mockReset()
    searchParams.current = new URLSearchParams()
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({
        access: { trialEndsAt: null, trialExpired: false, suspended: false, accessUntil: null },
      })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('warns that the free trial ended and the plan must be activated', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({ access: apiExpiredTrialAccess })
    renderWithProviders(<TenantPlanPage />)

    expect(
      await screen.findByRole('heading', { name: 'Seu teste grátis terminou' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Seu teste grátis terminou em 10\/12\/2026/)).toBeInTheDocument()
    expect(screen.getByText(/continuam salvos/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeEnabled()
  })

  it('shows the overdue state and the payment buttons for an overdue account', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByRole('heading', { name: 'Seu acesso venceu' })).toBeInTheDocument()
    expect(screen.getByText(/continuam salvos/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeEnabled()
  })

  it('plan page shows "Seu plano: R$ 99,90, vence em 10/04/2027" with the pay button when a charge is pending', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: {
        ...apiTrialSubscription,
        accessUntil: '2027-04-10',
        monthlyPrice: 99.9,
        pendingPaymentId: 'pay_1',
        pendingValue: 99.9,
        pendingDueDate: '2027-04-10',
      },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText('Seu plano: R$ 99,90, vence em 10/04/2027')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeEnabled()
  })

  it('does not show the pending charge line without a pending charge', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10' },
    })
    renderWithProviders(<TenantPlanPage />)

    await screen.findByText('Mensalidade do plano')
    expect(screen.queryByText(/Seu plano:/)).not.toBeInTheDocument()
  })

  it('shows until when the free trial is valid', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { ...apiExpiredTrialAccess, trialExpired: false },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(
      await screen.findByRole('heading', { name: 'Você está no teste grátis' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/O teste vai até 10\/12\/2026/)).toBeInTheDocument()
  })

  it('shows the plan, the usage and the account limit warning', async () => {
    renderWithProviders(<TenantPlanPage />)

    await screen.findByText('Mensalidade do plano')
    expect(fieldValue('Mensalidade do plano')).toHaveTextContent('49,99')
    expect(fieldValue('Imóveis')).toHaveTextContent('2 de 2')
    expect(fieldValue('Imóvel extra')).toHaveTextContent('Não permitido')
    expect(
      screen.getByText(
        'A conta atingiu o limite de imóveis do plano. Novos cadastros ficam bloqueados.',
      ),
    ).toBeInTheDocument()
  })

  it('warns that the account is billing-exempt and hides the limit warning', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
      plan: { ...apiTenantPlan, billingExempt: true },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText(/Esta conta é isenta de cobrança/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Pagar 1 mês' })).not.toBeInTheDocument()
    expect(screen.queryByText(/atingiu o limite de imóveis/)).not.toBeInTheDocument()
  })

  it('shows the extra unit price when the plan charges overage', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
      plan: {
        ...apiTenantPlan,
        accountType: 'AGENCY',
        extraUnitPrice: 19.99,
        capacity: {
          ...apiTenantPlan.capacity,
          usageUnit: 'BROKERS',
          used: 3,
          includedUnits: 10,
          remainingUnits: 7,
          blocksOverage: false,
          state: 'AVAILABLE',
        },
      },
    })
    renderWithProviders(<TenantPlanPage />)

    await screen.findByText('Mensalidade do plano')
    expect(fieldValue('Corretores')).toHaveTextContent('3 de 10')
    expect(fieldValue('Corretor extra')).toHaveTextContent('19,99 cada')
    expect(screen.queryByText(/limite/)).not.toBeInTheDocument()
  })

  it('highlights the price that the payment charges, without the extra units', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
      plan: {
        ...apiTenantPlan,
        accountType: 'BROKER',
        monthlyPrice: 99.99,
        extraUnitPrice: 9.99,
        capacity: { ...apiTenantPlan.capacity, used: 12, includedUnits: 10, blocksOverage: false },
        monthlyCharge: {
          usageUnit: 'PROPERTIES',
          usage: 12,
          includedUnits: 10,
          extraUnits: 2,
          basePrice: 99.99,
          extraAmount: 19.98,
          total: 119.97,
        },
      },
    })
    renderWithProviders(<TenantPlanPage />)

    await screen.findByRole('button', { name: 'Pagar 1 mês' })
    expect(screen.queryByText(/119,97/)).not.toBeInTheDocument()
    expect(screen.queryByText('Extras este mês')).not.toBeInTheDocument()
  })

  it('warns when the plan does not load', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockRejectedValue(new Error('falhou'))
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText('Não foi possível carregar o plano.')).toBeInTheDocument()
  })

  it('compares the registered plans and marks the plan of the account type', async () => {
    renderWithProviders(<TenantPlanPage />)

    const plans = await screen.findByRole('list', { name: 'Planos do Ketris' })
    const cards = within(plans).getAllByRole('listitem')
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveTextContent('Pessoa física')
    expect(cards[0]).toHaveTextContent('49,99')
    expect(cards[0]).toHaveTextContent('Seu plano')
    expect(cards[1]).toHaveTextContent('99,99')
    expect(cards[1]).toHaveTextContent('10 imóveis incluídos')
    expect(cards[1]).toHaveTextContent('Outro tipo de conta')
    expect(within(plans).queryByRole('button')).not.toBeInTheDocument()
    expect(cards[2]).toHaveTextContent('10 corretores incluídos')
  })

  it('shows the monthly fee Pix after subscribing', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockResolvedValue({
      pix: apiSubscriptionPix,
      cardCheckout: null,
    })
    renderWithProviders(<TenantPlanPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pagar com Pix' }))

    expect(await screen.findByRole('img', { name: 'QR Code do Pix' })).toHaveAttribute(
      'src',
      'data:image/png;base64,aW1hZ2Vt',
    )
    expect(screen.getByText('00020126580014br.gov.bcb.pix')).toBeInTheDocument()
    expect(screen.getByText(/Aguardando a confirmação do pagamento/)).toBeInTheDocument()
  })

  it('shows the card page after choosing the card', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockResolvedValue({
      pix: null,
      cardCheckout: apiSubscriptionCardCheckout,
    })
    renderWithProviders(<TenantPlanPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pagar com cartão' }))

    expect(await screen.findByRole('link', { name: /Abrir página de pagamento/ })).toHaveAttribute(
      'href',
      'https://sandbox.asaas.com/i/pay_1',
    )
    expect(dashboardService.startTenantSubscription).toHaveBeenCalledWith('CREDIT_CARD')
  })

  it('makes it clear when payment is unavailable', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, paymentAvailable: false },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText(/O pagamento está indisponível no momento/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeDisabled()
  })

  it('asks for the owner document when the account lacks it', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockRejectedValue({
      isAxiosError: true,
      response: { status: 422, data: { error: { code: 'SUBSCRIPTION_PAYER_INCOMPLETE' } } },
    })
    renderWithProviders(<TenantPlanPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pagar com Pix' }))

    expect(await screen.findByText(/cadastre o CPF ou o CNPJ/)).toBeInTheDocument()
  })

  it('shows until when the access is paid and keeps the pay button enabled', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10' },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByRole('heading', { name: 'Seu plano está ativo' })).toBeInTheDocument()
    expect(screen.getByText(/Acesso até 10\/04\/2027/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeEnabled()
  })

  it('warns that the access is about to end', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-03-25' },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(
      await screen.findByRole('heading', { name: 'Seu acesso está perto de vencer' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeEnabled()
  })

  it('keeps the return path to the property that required the subscription', async () => {
    searchParams.current = new URLSearchParams({ property: 'property-1' })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByRole('link', { name: 'Voltar ao imóvel' })).toHaveAttribute(
      'href',
      '/dashboard/properties/property-1',
    )
  })

  it('ignores an invalid return path', async () => {
    searchParams.current = new URLSearchParams({ property: '../../outra-pagina' })
    renderWithProviders(<TenantPlanPage />)

    await screen.findByRole('list', { name: 'Planos do Ketris' })
    expect(screen.queryByRole('link', { name: 'Voltar ao imóvel' })).not.toBeInTheDocument()
  })
})
