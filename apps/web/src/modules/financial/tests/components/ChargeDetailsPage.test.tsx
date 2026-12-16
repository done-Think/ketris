import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ChargeDetailsPage } from '../../components/ChargeDetailsPage'
import { apiCharge, auditEvent } from '../fixtures/charge'
import { renderWithProviders } from '@/test/render'
import { apiError } from '../fixtures/api-error'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  enqueueSnackbar: vi.fn(),
  session: { user: { id: 'owner' }, tenantId: 'tenant', role: 'OWNER' },
}))
vi.mock('../../services/financial-service', async () => ({
  financialService: (await import('../fixtures/mocks')).financialServiceMock,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: mocks.session, status: 'authenticated' }),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.enqueueSnackbar }) }))
vi.mock('@/i18n/navigation', async () => ({
  ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
  useRouter: () => ({ push: mocks.push }),
}))

const { financialServiceMock: service } = await import('../fixtures/mocks')

const receipt = {
  id: 'receipt-1',
  name: 'comprovante.pdf',
  contentType: 'application/pdf',
  size: 2048,
  uploadedAt: '2026-10-08T15:00:00.000Z',
}
const paidCharge = apiCharge({
  status: 'PAID',
  paidAt: '2026-10-08T00:00:00.000Z',
  paymentMethod: 'PIX',
  receipt,
})

const assign = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  mocks.session.role = 'OWNER'
  service.getCharge.mockResolvedValue(apiCharge())
  service.getHistory.mockResolvedValue({ events: [auditEvent()] })
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => vi.unstubAllGlobals())

describe('ChargeDetailsPage', () => {
  it('renders mixed historical fields and unknown fields without changing the audit data', async () => {
    const event = auditEvent({
      action: 'UPDATED',
      changedFields: ['description', 'amount', 'campo-desconhecido'],
    })
    const stored = JSON.stringify(event)
    service.getHistory.mockResolvedValue({ events: [event] })
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Alterou: descrição, valor, campo-desconhecido')).toBeVisible()
    expect(JSON.stringify(event)).toBe(stored)
  })

  it('shows the charge details, links and history for the owner', async () => {
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByRole('heading', { name: 'COB-2026-0001' })).toBeVisible()
    expect(screen.getByText('CTR-2026-0001')).toBeVisible()
    expect(screen.getByText('mariana@example.com')).toBeVisible()
    expect(screen.getByText('Não paga')).toBeVisible()
    expect(screen.getByText('Nenhum comprovante anexado.')).toBeVisible()
    expect(await screen.findByText('Cobrança criada')).toBeVisible()
    expect(screen.getByText(/Ana Dona/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cancelar cobrança' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Estornar pagamento' })).toBeNull()
  })

  it('registers a payment with a receipt', async () => {
    service.uploadReceipt.mockResolvedValue('upload-token')
    service.registerPayment.mockResolvedValue(paidCharge)
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar pagamento' }))
    const dialog = await screen.findByRole('dialog')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pagamento' }))
    expect(await within(dialog).findByText('Informe a forma de pagamento')).toBeVisible()

    await userEvent.type(within(dialog).getByLabelText('Data do pagamento'), '2026-10-08')
    await userEvent.type(within(dialog).getByLabelText('Forma de pagamento'), 'PIX')
    const file = new File(['%PDF'], 'comprovante.pdf', { type: 'application/pdf' })
    await userEvent.upload(within(dialog).getByLabelText('Anexar comprovante'), file)
    expect(within(dialog).getByText('comprovante.pdf')).toBeVisible()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pagamento' }))

    await waitFor(() =>
      expect(service.registerPayment).toHaveBeenCalledWith('charge-1', {
        paidAt: '2026-10-08',
        paymentMethod: 'PIX',
        receiptUploadToken: 'upload-token',
      }),
    )
    expect(service.uploadReceipt).toHaveBeenCalledWith('charge-1', file)
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Pagamento registrado', {
      variant: 'success',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('rejects a receipt in an unsupported format before uploading', async () => {
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar pagamento' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Data do pagamento'), '2026-10-08')
    await userEvent.type(within(dialog).getByLabelText('Forma de pagamento'), 'PIX')
    const word = new File(['x'], 'comprovante.docx', { type: 'application/msword' })
    await userEvent.upload(within(dialog).getByLabelText('Anexar comprovante'), word, {
      applyAccept: false,
    })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pagamento' }))

    expect(await within(dialog).findByText('Envie um PDF, JPG ou PNG')).toBeVisible()
    expect(service.uploadReceipt).not.toHaveBeenCalled()
    expect(service.registerPayment).not.toHaveBeenCalled()
  })

  it('does not send a payment dated after today in São Paulo', async () => {
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar pagamento' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Data do pagamento'), '2099-01-01')
    await userEvent.type(within(dialog).getByLabelText('Forma de pagamento'), 'PIX')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pagamento' }))

    expect(
      await within(dialog).findByText('A data do pagamento não pode ser no futuro'),
    ).toBeVisible()
    expect(service.registerPayment).not.toHaveBeenCalled()
  })

  it('reverses a paid charge with a reason and downloads the current receipt', async () => {
    service.getCharge.mockResolvedValue(paidCharge)
    service.reversePayment.mockResolvedValue(apiCharge())
    service.downloadReceipt.mockResolvedValue({ url: 'https://s3/receipt', expiresAt: '' })
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('PIX')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancelar cobrança' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Baixar comprovante.pdf' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://s3/receipt'))
    expect(service.downloadReceipt).toHaveBeenCalledWith('charge-1', 'receipt-1')

    await userEvent.click(screen.getByRole('button', { name: 'Estornar pagamento' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Motivo do estorno'), 'Pix devolvido')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Estornar pagamento' }))

    await waitFor(() =>
      expect(service.reversePayment).toHaveBeenCalledWith('charge-1', { reason: 'Pix devolvido' }),
    )
  })

  it('lets the owner download a reversed receipt from the history', async () => {
    service.getHistory.mockResolvedValue({
      events: [
        auditEvent({ id: 'e2', action: 'PAYMENT_REVERSED', reason: 'Pix devolvido', receipt }),
        auditEvent({ id: 'e1', action: 'UPDATED', changedFields: ['amount', 'dueDate'] }),
      ],
    })
    service.downloadReceipt.mockResolvedValue({ url: 'https://s3/old', expiresAt: '' })
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Pagamento estornado')).toBeVisible()
    expect(screen.getByText('Motivo: Pix devolvido')).toBeVisible()
    expect(screen.getByText('Alterou: valor, vencimento')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Baixar comprovante.pdf' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://s3/old'))
  })

  it('shows the cancellation data of a cancelled charge without actions', async () => {
    service.getCharge.mockResolvedValue(
      apiCharge({
        status: 'CANCELED',
        cancelledAt: '2026-10-09T15:00:00.000Z',
        cancellationReason: 'Contrato rescindido',
      }),
    )
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Contrato rescindido')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Estornar pagamento' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancelar cobrança' })).toBeNull()
  })

  it('shows the API reason when a concurrent change blocks the cancellation', async () => {
    service.cancelCharge.mockRejectedValue(apiError('CHARGE_CONCURRENT_CHANGE'))
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar cobrança' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Motivo do cancelamento'), 'Duplicada')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar cobrança' }))

    await waitFor(() =>
      expect(mocks.enqueueSnackbar).toHaveBeenCalledWith(
        'A cobrança foi alterada por outra pessoa. Recarregue e tente de novo.',
        { variant: 'error' },
      ),
    )
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it.each(['RENTER', 'PROPERTY_OWNER'])(
    'lets %s read the charge and download the receipt, without history or actions',
    async (role) => {
      mocks.session.role = role
      service.getCharge.mockResolvedValue(paidCharge)
      renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

      expect(await screen.findByRole('button', { name: 'Baixar comprovante.pdf' })).toBeVisible()
      expect(screen.queryByText('Histórico')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Estornar pagamento' })).toBeNull()
      expect(service.getHistory).not.toHaveBeenCalled()
    },
  )

  it('shows the rent as payable to the renter, who is the one paying it', async () => {
    mocks.session.role = 'RENTER'
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByRole('heading', { name: 'COB-2026-0001' })).toBeVisible()
    expect(screen.getByText('A pagar')).toBeVisible()
    expect(screen.getByText(/^A pagar —/)).toBeVisible()
    expect(screen.queryByText('A receber')).toBeNull()
    expect(screen.queryByText(/A receber/)).toBeNull()
  })

  it.each(['OWNER', 'PROPERTY_OWNER'])(
    'keeps the rent as receivable for %s, who receives it',
    async (role) => {
      mocks.session.role = role
      renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

      expect(await screen.findByRole('heading', { name: 'COB-2026-0001' })).toBeVisible()
      expect(screen.getByText('A receber')).toBeVisible()
      expect(screen.getByText(/^A receber —/)).toBeVisible()
      expect(screen.queryByText(/A pagar/)).toBeNull()
    },
  )

  it('shows a not found state with a way back to the list', async () => {
    service.getCharge.mockRejectedValue(apiError('CHARGE_NOT_FOUND', 404))
    renderWithProviders(<ChargeDetailsPage chargeId="missing" />)

    expect(await screen.findByText('Cobrança não encontrada.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para Cobranças' }))
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/finance/charges')
  })

  it('offers a retry when loading fails for another reason', async () => {
    service.getCharge.mockRejectedValueOnce(new Error('network')).mockResolvedValue(apiCharge())
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('heading', { name: 'COB-2026-0001' })).toBeVisible()
  })
})

describe('ChargeDetailsPage late payment charges', () => {
  const lateFees = {
    lateFeeRate: 2,
    monthlyInterestRate: 1,
    daysLate: 15,
    lateFee: 56,
    interest: 14,
    total: 2870,
    lateFeeWaived: false,
    interestWaived: false,
  }
  const valueOf = (label: string) => screen.getByText(label).nextSibling

  it('shows the late fee, the interest and the updated total of an overdue charge', async () => {
    service.getCharge.mockResolvedValue(apiCharge({ status: 'OVERDUE', lateFees }))
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Multa (2%)')).toBeVisible()
    expect(valueOf('Multa (2%)')).toHaveTextContent('R$ 56,00')
    expect(valueOf('Juros (1% ao mês, 15 dias)')).toHaveTextContent('R$ 14,00')
    expect(valueOf('Total atualizado hoje')).toHaveTextContent('R$ 2.870,00')
  })

  it('shows what was received with the charges of the payment date', async () => {
    service.getCharge.mockResolvedValue(
      apiCharge({
        status: 'PAID',
        paidAt: '2026-10-15T00:00:00.000Z',
        paymentMethod: 'PIX',
        lateFees: { ...lateFees, daysLate: 5, interest: 4.67, total: 2860.67 },
      }),
    )
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Total recebido')).toBeVisible()
    expect(valueOf('Juros (1% ao mês, 5 dias)')).toHaveTextContent('R$ 4,67')
    expect(valueOf('Total recebido')).toHaveTextContent('R$ 2.860,67')
  })

  it('does not show late payment lines when there is nothing to add', async () => {
    service.getCharge.mockResolvedValue(
      apiCharge({ lateFees: { ...lateFees, daysLate: 0, lateFee: 0, interest: 0, total: 2800 } }),
    )
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByRole('heading', { name: 'COB-2026-0001' })).toBeVisible()
    expect(screen.queryByText(/^Multa/)).toBeNull()
    expect(screen.queryByText('Total atualizado hoje')).toBeNull()
  })

  it('recalculates the amount due when the payment date changes', async () => {
    service.getCharge.mockResolvedValue(apiCharge({ status: 'OVERDUE', lateFees }))
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar pagamento' }))
    const dialog = await screen.findByRole('dialog')
    const summary = within(dialog).getByRole('group', { name: 'Valor a receber' })
    const date = within(dialog).getByLabelText('Data do pagamento')
    const line = (label: string) => within(summary).getByText(label).nextSibling

    expect(line('A receber nesta data')).toHaveTextContent('R$ 2.870,00')

    await userEvent.type(date, '2026-11-09')
    expect(line('Juros (1% ao mês, 30 dias)')).toHaveTextContent('R$ 28,00')
    expect(line('A receber nesta data')).toHaveTextContent('R$ 2.884,00')

    await userEvent.clear(date)
    await userEvent.type(date, '2026-10-10')
    expect(summary).not.toHaveTextContent('Multa')
    expect(line('A receber nesta data')).toHaveTextContent('R$ 2.800,00')
  })

  it('does not show the amount due for a charge without late payment rates', async () => {
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar pagamento' }))
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).queryByRole('group', { name: 'Valor a receber' })).toBeNull()
  })
})

describe('ChargeDetailsPage late fee waiver', () => {
  const lateFees = {
    lateFeeRate: 2,
    monthlyInterestRate: 1,
    daysLate: 15,
    lateFee: 56,
    interest: 14,
    total: 2870,
    lateFeeWaived: false,
    interestWaived: false,
  }

  async function openWaiver() {
    await userEvent.click(await screen.findByRole('button', { name: 'Dispensar encargos' }))
    return screen.findByRole('dialog')
  }

  it('waives the late fee with a reason', async () => {
    service.getCharge.mockResolvedValue(apiCharge({ status: 'OVERDUE', lateFees }))
    service.waiveLateFees.mockResolvedValue(
      apiCharge({ status: 'OVERDUE', lateFees: { ...lateFees, lateFee: 0, total: 2814 } }),
    )
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    const dialog = await openWaiver()

    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: /^Multa \(2%\): R\$\s56,00$/ }),
    )
    await userEvent.type(within(dialog).getByLabelText('Motivo da dispensa'), 'Primeiro atraso')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Dispensar' }))

    await waitFor(() =>
      expect(service.waiveLateFees).toHaveBeenCalledWith('charge-1', {
        waiveLateFee: true,
        waiveInterest: false,
        reason: 'Primeiro atraso',
      }),
    )
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Encargos dispensados', {
      variant: 'success',
    })
  })

  it('asks to choose what to waive and why', async () => {
    service.getCharge.mockResolvedValue(apiCharge({ status: 'OVERDUE', lateFees }))
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    const dialog = await openWaiver()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Dispensar' }))

    expect(await within(dialog).findByText('Escolha a multa, os juros ou os dois')).toBeVisible()
    expect(within(dialog).getByText('Informe o motivo (mínimo de 3 caracteres)')).toBeVisible()
    expect(service.waiveLateFees).not.toHaveBeenCalled()
  })

  it('shows what was already waived instead of offering it again', async () => {
    service.getCharge.mockResolvedValue(
      apiCharge({
        status: 'OVERDUE',
        lateFees: { ...lateFees, lateFee: 0, total: 2814, lateFeeWaived: true },
      }),
    )
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Dispensada')).toBeVisible()
    const dialog = await openWaiver()
    expect(within(dialog).getByText(/^Multa \(2%\): R\$\s0,00 · já dispensado$/)).toBeVisible()
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1)
  })

  it('offers only what is above zero today', async () => {
    service.getCharge.mockResolvedValue(
      apiCharge({
        status: 'OVERDUE',
        lateFees: { ...lateFees, monthlyInterestRate: 0, interest: 0, total: 2856 },
      }),
    )
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    const dialog = await openWaiver()

    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1)
    expect(
      within(dialog).getByRole('checkbox', { name: /^Multa \(2%\): R\$\s56,00$/ }),
    ).toBeInTheDocument()
    expect(within(dialog).queryByText(/^Juros/)).toBeNull()
  })

  it('does not offer the waiver without late charges or to an agent', async () => {
    const view = renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    expect(await screen.findByRole('button', { name: 'Registrar pagamento' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Dispensar encargos' })).toBeNull()
    view.unmount()

    mocks.session.role = 'AGENT'
    service.getCharge.mockResolvedValue(apiCharge({ status: 'OVERDUE', lateFees }))
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)
    expect(await screen.findByText('Total atualizado hoje')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Dispensar encargos' })).toBeNull()
  })

  it('names the waiver in the history', async () => {
    service.getHistory.mockResolvedValue({
      events: [
        auditEvent({
          action: 'LATE_FEES_WAIVED',
          changedFields: ['lateFee', 'interest'],
          reason: 'Acordo',
        }),
      ],
    })
    renderWithProviders(<ChargeDetailsPage chargeId="charge-1" />)

    expect(await screen.findByText('Encargos dispensados')).toBeVisible()
    expect(screen.getByText('Alterou: multa, juros')).toBeVisible()
  })
})
