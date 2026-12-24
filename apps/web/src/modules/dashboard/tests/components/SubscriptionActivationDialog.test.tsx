import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SubscriptionActivationDialog } from '../../components/SubscriptionActivationDialog'
import { dashboardService } from '../../services/dashboard-service'
import {
  apiSubscriptionCardCheckout,
  apiSubscriptionPix,
  apiTenantPlan,
  apiTrialSubscription,
} from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: {
    getTenantPlan: vi.fn(),
    getTenantSubscription: vi.fn(),
    startTenantSubscription: vi.fn(),
  },
}))

function renderDialog(onClose = vi.fn()) {
  renderWithProviders(<SubscriptionActivationDialog open onClose={onClose} />)
  return { onClose }
}

describe('SubscriptionActivationDialog', () => {
  beforeEach(() => {
    vi.mocked(useSession).mockReturnValue({
      data: { tenantId: 'tenant-1', role: 'OWNER', accountType: 'BROKER', user: { id: 'user-1' } },
      status: 'authenticated',
      update: vi.fn(),
    } as unknown as ReturnType<typeof useSession>)
    vi.mocked(dashboardService.getTenantPlan)
      .mockReset()
      .mockResolvedValue({ plan: { ...apiTenantPlan, accountType: 'BROKER', monthlyPrice: 99.99 } })
    vi.mocked(dashboardService.getTenantSubscription)
      .mockReset()
      .mockResolvedValue({ subscription: apiTrialSubscription })
    vi.mocked(dashboardService.startTenantSubscription).mockReset()
  })

  it('shows the plan of the account type and pays it with Pix', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockResolvedValue({
      subscription: { ...apiTrialSubscription, status: 'PENDING', monthlyPrice: 99.99 },
      pix: apiSubscriptionPix,
      cardCheckout: null,
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    expect(await within(dialog).findByText('Corretor')).toBeVisible()
    expect(within(dialog).getByText(/99,99 por mês/)).toBeVisible()
    expect(within(dialog).getByText(/para publicar imóveis depois do teste grátis/)).toBeVisible()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Pagar com Pix' }))

    expect(await within(dialog).findByRole('img', { name: 'QR Code do Pix' })).toBeVisible()
    expect(vi.mocked(dashboardService.startTenantSubscription).mock.calls).toEqual([['PIX']])
    expect(within(dialog).queryByRole('button', { name: 'Pagar com Pix' })).not.toBeInTheDocument()
  })

  it('offers the card page in a new tab and lets the person go back to Pix', async () => {
    const pending = { ...apiTrialSubscription, status: 'PENDING' as const, monthlyPrice: 99.99 }
    vi.mocked(dashboardService.startTenantSubscription)
      .mockResolvedValueOnce({
        subscription: pending,
        pix: null,
        cardCheckout: apiSubscriptionCardCheckout,
      })
      .mockResolvedValueOnce({
        subscription: pending,
        pix: apiSubscriptionPix,
        cardCheckout: null,
      })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Pagar com cartão' }))

    const link = await within(dialog).findByRole('link', { name: /Abrir página de pagamento/ })
    expect(link).toHaveAttribute('href', 'https://sandbox.asaas.com/i/pay_1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(vi.mocked(dashboardService.startTenantSubscription).mock.calls).toEqual([
      ['CREDIT_CARD'],
    ])

    await userEvent.click(within(dialog).getByRole('button', { name: 'Pagar com Pix' }))

    expect(await within(dialog).findByRole('img', { name: 'QR Code do Pix' })).toBeVisible()
    expect(
      within(dialog).queryByRole('link', { name: /Abrir página de pagamento/ }),
    ).not.toBeInTheDocument()
  })

  it('says publishing is free once the subscription is active', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      subscription: { ...apiTrialSubscription, active: true, status: 'ACTIVE' },
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    expect(await within(dialog).findByText(/Assinatura ativa/)).toBeVisible()
    expect(within(dialog).queryByRole('button', { name: 'Pagar com Pix' })).not.toBeInTheDocument()
  })

  it('warns that the payment is unavailable and offers no payment', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      subscription: { ...apiTrialSubscription, paymentAvailable: false },
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    expect(await within(dialog).findByText(/pagamento está indisponível/)).toBeVisible()
    expect(within(dialog).queryByRole('button', { name: 'Pagar com Pix' })).not.toBeInTheDocument()
  })

  it('explains what is missing when the payer data is incomplete', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockRejectedValue({
      isAxiosError: true,
      response: { status: 422, data: { error: { code: 'SUBSCRIPTION_PAYER_INCOMPLETE' } } },
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Pagar com Pix' }))

    expect(await within(dialog).findByText(/cadastre o CPF ou o CNPJ/)).toBeVisible()
  })

  it('closes from the close button', async () => {
    const { onClose } = renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
