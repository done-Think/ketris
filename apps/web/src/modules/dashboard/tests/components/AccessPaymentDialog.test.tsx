import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AccessPaymentDialog } from '../../components/AccessPaymentDialog'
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
  renderWithProviders(<AccessPaymentDialog open onClose={onClose} />)
  return { onClose }
}

describe('AccessPaymentDialog', () => {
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
      .mockResolvedValue({ accessPlan: { ...apiTrialSubscription, monthlyPrice: 99.99 } })
    vi.mocked(dashboardService.startTenantSubscription).mockReset()
  })

  it('shows the plan of the account type and pays it with Pix', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockResolvedValue({
      pix: apiSubscriptionPix,
      cardCheckout: null,
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    expect(await within(dialog).findByText('Corretor')).toBeVisible()
    expect(within(dialog).getByText(/99,99 por mês/)).toBeVisible()
    expect(within(dialog).getByText(/para publicar imóveis depois do teste grátis/)).toBeVisible()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Pagar com Pix' }))

    expect(await within(dialog).findByRole('img', { name: 'QR Code do Pix' })).toBeVisible()
    expect(vi.mocked(dashboardService.startTenantSubscription).mock.calls).toEqual([['PIX']])
    expect(within(dialog).queryByRole('button', { name: 'Pagar com Pix' })).not.toBeInTheDocument()
  })

  it('offers the card page in a new tab and lets the person go back to Pix', async () => {
    vi.mocked(dashboardService.startTenantSubscription)
      .mockResolvedValueOnce({
        pix: null,
        cardCheckout: apiSubscriptionCardCheckout,
      })
      .mockResolvedValueOnce({
        pix: apiSubscriptionPix,
        cardCheckout: null,
      })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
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

  it('shows the access date and keeps the payment buttons while access is valid', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10' },
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    expect(await within(dialog).findByText('Acesso até 10/04/2027')).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'Pagar com Pix' })).toBeEnabled()
    expect(within(dialog).getByRole('button', { name: 'Pagar com cartão' })).toBeEnabled()
  })

  it('removes the Pix panel once the payment moves the access date', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockResolvedValue({
      pix: apiSubscriptionPix,
      cardCheckout: null,
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    const payWithPix = await within(dialog).findByRole('button', { name: 'Pagar com Pix' })
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, accessUntil: '2027-04-10' },
    })
    await userEvent.click(payWithPix)

    expect(await within(dialog).findByText('Acesso até 10/04/2027')).toBeVisible()
    await waitFor(() =>
      expect(within(dialog).queryByRole('img', { name: 'QR Code do Pix' })).not.toBeInTheDocument(),
    )
  })

  it('warns that the payment is unavailable and offers no payment', async () => {
    vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
      accessPlan: { ...apiTrialSubscription, paymentAvailable: false },
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    expect(await within(dialog).findByText(/pagamento está indisponível/)).toBeVisible()
    expect(within(dialog).queryByRole('button', { name: 'Pagar com Pix' })).not.toBeInTheDocument()
  })

  it('explains what is missing when the payer data is incomplete', async () => {
    vi.mocked(dashboardService.startTenantSubscription).mockRejectedValue({
      isAxiosError: true,
      response: { status: 422, data: { error: { code: 'SUBSCRIPTION_PAYER_INCOMPLETE' } } },
    })
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Pagar com Pix' }))

    expect(await within(dialog).findByText(/cadastre o CPF ou o CNPJ/)).toBeVisible()
  })

  it('closes from the close button', async () => {
    const { onClose } = renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
