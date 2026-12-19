import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TenantPlanPage } from '../../components/TenantPlanPage'
import { dashboardService } from '../../services/dashboard-service'
import { apiExpiredTrialAccess, apiTenantPlan } from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1', role: 'OWNER', user: { id: 'owner-1' } } }),
}))
vi.mock('@shared/components/layout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/components/layout')>()),
  DashboardNotificationsButton: () => null,
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getTenantPlan: vi.fn(), getTenantAccess: vi.fn() },
}))

function fieldValue(label: string) {
  return screen.getByText(label).nextElementSibling
}

describe('TenantPlanPage', () => {
  beforeEach(() => {
    vi.mocked(dashboardService.getTenantPlan).mockReset().mockResolvedValue({ plan: apiTenantPlan })
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: { trialEndsAt: null, trialExpired: false } })
  })

  it('avisa que o teste grátis terminou e que o plano precisa ser ativado', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({ access: apiExpiredTrialAccess })
    renderWithProviders(<TenantPlanPage />)

    expect(
      await screen.findByText(
        'O teste grátis terminou em 10/12/2026. Ative o plano para voltar a usar o Ketris.',
      ),
    ).toBeInTheDocument()
  })

  it('mostra o plano, o uso e o aviso de limite da conta', async () => {
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText('Pessoa física')).toBeInTheDocument()
    expect(fieldValue('Uso')).toHaveTextContent('2 de 2 imóveis')
    expect(fieldValue('Unidade extra')).toHaveTextContent(
      'Não cobrada: o plano bloqueia o que passar do incluído',
    )
    expect(fieldValue('Mensalidade estimada')).toHaveTextContent('49,99')
    expect(
      screen.getByText(
        'A conta atingiu o limite de imóveis do plano. Novos cadastros ficam bloqueados.',
      ),
    ).toBeInTheDocument()
  })

  it('avisa que a conta é isenta e não mostra o aviso de limite', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
      plan: { ...apiTenantPlan, billingExempt: true },
    })
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText(/Esta conta é isenta de cobrança/)).toBeVisible()
    expect(screen.queryByText(/atingiu o limite de imóveis/)).not.toBeInTheDocument()
  })

  it('mostra o preço da unidade extra quando o plano cobra excedente', async () => {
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

    expect(await screen.findByText('Imobiliária')).toBeInTheDocument()
    expect(fieldValue('Unidade extra')).toHaveTextContent('19,99 por corretor acima do incluído')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('avisa quando o plano não carrega', async () => {
    vi.mocked(dashboardService.getTenantPlan).mockRejectedValue(new Error('falhou'))
    renderWithProviders(<TenantPlanPage />)

    expect(await screen.findByText('Não foi possível carregar o plano.')).toBeInTheDocument()
  })
})
