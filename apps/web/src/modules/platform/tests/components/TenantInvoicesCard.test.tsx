import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { TenantInvoicesCard } from '../../components/TenantInvoicesCard'
import type { ApiPlatformInvoice } from '../../types/platform-invoice'

const { useTenantInvoices, markPaid, enqueueSnackbar } = vi.hoisted(() => ({
  useTenantInvoices: vi.fn(),
  markPaid: vi.fn(),
  enqueueSnackbar: vi.fn(),
}))
vi.mock('../../hooks/use-tenants', () => ({
  useTenantInvoices,
  useMarkInvoicePaid: () => ({ mutateAsync: markPaid, isPending: false }),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))

const invoice = (overrides: Partial<ApiPlatformInvoice>): ApiPlatformInvoice => ({
  id: 'inv-nov',
  tenantId: 'roberto',
  referenceMonth: '2026-11-01T00:00:00.000Z',
  dueDate: '2026-11-10T00:00:00.000Z',
  accountType: 'BROKER',
  usage: 12,
  includedUnits: 10,
  extraUnits: 2,
  basePrice: 99.99,
  extraAmount: 19.98,
  total: 119.97,
  status: 'OPEN',
  overdue: true,
  paidAt: null,
  paidByName: null,
  createdAt: '2026-11-01T12:00:00.000Z',
  ...overrides,
})

const invoices = [
  invoice({ id: 'inv-dez', referenceMonth: '2026-12-01T00:00:00.000Z', overdue: false }),
  invoice({}),
  invoice({
    id: 'inv-out',
    referenceMonth: '2026-10-01T00:00:00.000Z',
    status: 'PAID',
    overdue: false,
    paidAt: '2026-10-08T15:00:00.000Z',
    paidByName: 'Ana Admin',
  }),
]

function renderCard(canManage = true) {
  return render(
    <ThemeProvider theme={theme}>
      <TenantInvoicesCard tenantId="roberto" canManage={canManage} />
    </ThemeProvider>,
  )
}

function rowOf(month: RegExp) {
  return screen.getByText(month).closest('li') as HTMLElement
}

describe('TenantInvoicesCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useTenantInvoices).mockReturnValue({
      isPending: false,
      isError: false,
      data: invoices,
    })
    markPaid.mockResolvedValue({})
  })

  it('lists the invoices with status, due date and who recorded the payment', () => {
    renderCard()

    expect(within(rowOf(/novembro de 2026/i)).getByText('Vencida')).toBeVisible()
    expect(within(rowOf(/novembro de 2026/i)).getByText('Vence em 10/11/2026')).toBeVisible()
    expect(within(rowOf(/dezembro de 2026/i)).getByText('Em aberto')).toBeVisible()
    expect(within(rowOf(/outubro de 2026/i)).getByText('Paga')).toBeVisible()
    expect(
      within(rowOf(/outubro de 2026/i)).getByText('Paga em 08/10/2026 por Ana Admin'),
    ).toBeVisible()
    expect(within(rowOf(/outubro de 2026/i)).queryByRole('button')).not.toBeInTheDocument()
  })

  it('marks the invoice as paid after confirmation', async () => {
    const user = setupUser()
    renderCard()

    await user.click(
      within(rowOf(/novembro de 2026/i)).getByRole('button', { name: 'Marcar como paga' }),
    )
    await user.click(screen.getByRole('button', { name: 'Confirmar pagamento' }))

    expect(markPaid).toHaveBeenCalledWith({ tenantId: 'roberto', invoiceId: 'inv-nov' })
    expect(enqueueSnackbar).toHaveBeenCalledWith('Pagamento registrado.', { variant: 'success' })
  })

  it('shows the same API message when the invoice is already paid', async () => {
    markPaid.mockRejectedValue(
      new AxiosError('conflict', '409', undefined, undefined, {
        status: 409,
        data: {
          error: { code: 'PLATFORM_INVOICE_ALREADY_PAID', message: 'Esta fatura já foi paga.' },
        },
      } as AxiosResponse),
    )
    const user = setupUser()
    renderCard()

    await user.click(
      within(rowOf(/novembro de 2026/i)).getByRole('button', { name: 'Marcar como paga' }),
    )
    await user.click(screen.getByRole('button', { name: 'Confirmar pagamento' }))

    expect(enqueueSnackbar).toHaveBeenCalledWith('Esta fatura já foi paga.', { variant: 'error' })
  })

  it('does not offer to mark as paid to non-ADMIN users', () => {
    renderCard(false)

    expect(screen.queryByRole('button', { name: 'Marcar como paga' })).not.toBeInTheDocument()
  })

  it('warns when there are no invoices', () => {
    vi.mocked(useTenantInvoices).mockReturnValue({ isPending: false, isError: false, data: [] })
    renderCard()

    expect(screen.getByText('Nenhuma fatura emitida ainda.')).toBeVisible()
  })
})
