import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ChargesPage } from '../../components/ChargesPage'
import { apiCharge, apiListItem, listResponse, summary } from '../fixtures/charge'
import { renderWithProviders } from '@/test/render'
import { apiError } from '../fixtures/api-error'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  enqueueSnackbar: vi.fn(),
  session: { user: { id: 'owner' }, tenantId: 'tenant', role: 'OWNER' },
  listContracts: vi.fn(),
}))
vi.mock('@/modules/contracts/services/contracts-service', () => ({
  contractsService: { list: mocks.listContracts },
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

const rows = [
  apiListItem(),
  apiListItem({
    id: 'charge-2',
    code: 'COB-2026-0002',
    status: 'PAID',
    payerName: 'Bruno Oliveira',
    propertyTitle: 'Apt Jardins',
  }),
  apiListItem({ id: 'charge-3', code: 'COB-2026-0003', status: 'OVERDUE', payerName: 'Carlos' }),
]

beforeEach(() => {
  vi.resetAllMocks()
  mocks.session.role = 'OWNER'
  service.listCharges.mockResolvedValue({
    ...listResponse(rows, 3),
    statusCounts: { ALL: 3, PENDING: 1, OVERDUE: 1, PAID: 1, SCHEDULED: 0, CANCELED: 0 },
  })
  service.getSummary.mockResolvedValue(summary())
  mocks.listContracts.mockResolvedValue({
    items: [
      {
        id: 'contract-9',
        code: 'CTR-2026-0009',
        propertyTitle: 'Studio Pinheiros',
        tenantName: 'Mariana Souza',
      },
    ],
    totalCount: 1,
    summary: { total: 1, active: 1, expiring30: 0, expiring90: 0, closed: 0 },
  })
})

const lastListCall = () => service.listCharges.mock.calls.at(-1)?.[0]

async function openRowMenu(code: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Ações ${code}` }))
  return screen.findByRole('menu')
}

describe('ChargesPage', () => {
  it('lists the charges with status counts and the owner KPIs', async () => {
    renderWithProviders(<ChargesPage />)

    expect(await screen.findByText('Mariana Souza')).toBeVisible()
    expect(screen.getByText('Bruno Oliveira')).toBeVisible()
    const filters = screen.getByRole('group', { name: 'Filtrar cobranças por status' })
    expect(within(filters).getByRole('button', { name: /Atrasada/ })).toHaveTextContent('1')
    expect(await screen.findByText('A receber este mês')).toBeVisible()
    expect(service.getSummary).toHaveBeenCalledWith(undefined)
    expect(lastListCall()).toEqual({
      type: 'RECEIVABLE',
      status: undefined,
      search: undefined,
      page: 1,
      pageSize: 6,
    })
  })

  it('filters by the derived overdue status and switches to payables', async () => {
    renderWithProviders(<ChargesPage />)
    await screen.findByText('Mariana Souza')

    await userEvent.click(screen.getByRole('button', { name: /Atrasada/ }))
    await waitFor(() => expect(lastListCall()).toMatchObject({ status: 'OVERDUE' }))

    await userEvent.click(screen.getByRole('tab', { name: 'A pagar' }))
    await waitFor(() =>
      expect(lastListCall()).toMatchObject({ type: 'PAYABLE', status: undefined }),
    )
  })

  it('opens the charge detail from the code', async () => {
    renderWithProviders(<ChargesPage />)
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'Ver detalhes COB-2026-0001' }))[0],
    )
    expect(mocks.push).toHaveBeenCalledWith({
      pathname: '/dashboard/finance/charges/[id]',
      params: { id: 'charge-1' },
    })
  })

  it('creates a charge without letting the user pick paid or cancelled', async () => {
    service.createCharge.mockResolvedValue(apiCharge())
    renderWithProviders(<ChargesPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Nova cobrança' }))
    const dialog = await screen.findByRole('dialog')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar cobrança' }))
    expect(await within(dialog).findByText('Informe a descrição')).toBeVisible()
    expect(service.createCharge).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Descrição'), 'Taxa de condomínio')
    await userEvent.clear(within(dialog).getByLabelText('Valor'))
    await userEvent.type(within(dialog).getByLabelText('Valor'), '045050')
    expect(within(dialog).getByLabelText('Valor')).toHaveValue('450,50')
    await userEvent.type(within(dialog).getByLabelText('Vencimento'), '2026-11-05')
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Status inicial' }))
    const options = within(await screen.findByRole('listbox')).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Pendente', 'Agendada'])
    await userEvent.click(options[1])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar cobrança' }))

    await waitFor(() =>
      expect(service.createCharge).toHaveBeenCalledWith({
        description: 'Taxa de condomínio',
        type: 'RECEIVABLE',
        amount: 450.5,
        dueDate: '2026-11-05',
        status: 'SCHEDULED',
      }),
    )
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Cobrança criada', { variant: 'success' })
  }, 20000)

  it('links a new charge to an active contract found by search, with the description optional', async () => {
    service.createCharge.mockResolvedValue(apiCharge())
    renderWithProviders(<ChargesPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Nova cobrança' }))
    const dialog = await screen.findByRole('dialog')

    await userEvent.type(within(dialog).getByRole('combobox', { name: /Contrato/ }), 'Pinheiros')
    await waitFor(() =>
      expect(mocks.listContracts).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'ACTIVE', search: 'Pinheiros' }),
      ),
    )
    await userEvent.click(
      await screen.findByRole('option', {
        name: 'CTR-2026-0009 · Studio Pinheiros · Mariana Souza',
      }),
    )
    await userEvent.clear(within(dialog).getByLabelText('Valor'))
    await userEvent.type(within(dialog).getByLabelText('Valor'), '012000')
    await userEvent.type(within(dialog).getByLabelText('Vencimento'), '2026-11-05')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar cobrança' }))

    await waitFor(() =>
      expect(service.createCharge).toHaveBeenCalledWith({
        contractId: 'contract-9',
        type: 'RECEIVABLE',
        amount: 120,
        dueDate: '2026-11-05',
        status: 'PENDING',
      }),
    )
  })

  it('does not offer the contract link when editing a charge', async () => {
    renderWithProviders(<ChargesPage />)
    const menu = await openRowMenu('COB-2026-0001')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Editar' }))
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).queryByRole('combobox', { name: /Contrato/ })).toBeNull()
  })

  it('edits an open charge without a status field', async () => {
    service.updateCharge.mockResolvedValue(apiCharge({ amount: 3000 }))
    renderWithProviders(<ChargesPage />)
    const menu = await openRowMenu('COB-2026-0001')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Editar' }))
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).queryByRole('combobox', { name: 'Status inicial' })).toBeNull()
    expect(
      within(dialog).getByText(
        'Para mudar o status, use registrar pagamento ou cancelar cobrança.',
      ),
    ).toBeVisible()
    expect(within(dialog).getByLabelText('Valor')).toHaveValue('2.800,00')
    await userEvent.clear(within(dialog).getByLabelText('Valor'))
    await userEvent.type(within(dialog).getByLabelText('Valor'), '300000')
    expect(within(dialog).getByLabelText('Valor')).toHaveValue('3.000,00')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() =>
      expect(service.updateCharge).toHaveBeenCalledWith('charge-1', {
        description: 'Aluguel outubro',
        type: 'RECEIVABLE',
        amount: 3000,
      }),
    )
  })

  it('only lets a paid charge change its description and hides cancel and delete', async () => {
    service.updateCharge.mockResolvedValue(apiCharge({ status: 'PAID' }))
    renderWithProviders(<ChargesPage />)
    const menu = await openRowMenu('COB-2026-0002')
    expect(within(menu).queryByRole('menuitem', { name: 'Cancelar cobrança' })).toBeNull()
    expect(within(menu).queryByRole('menuitem', { name: 'Excluir' })).toBeNull()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Editar' }))
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).getByLabelText('Valor')).toBeDisabled()
    expect(within(dialog).getByLabelText('Vencimento')).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Descrição'), ' (pago)')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() =>
      expect(service.updateCharge).toHaveBeenCalledWith('charge-2', {
        description: 'Aluguel outubro (pago)',
      }),
    )
  })

  it('edits the description of a paid charge due more than 5 years ago', async () => {
    service.listCharges.mockResolvedValue({
      ...listResponse(
        [
          apiListItem({
            id: 'charge-old',
            code: 'COB-2019-0001',
            status: 'PAID',
            dueDate: '2019-03-10T00:00:00.000Z',
          }),
        ],
        1,
      ),
      statusCounts: { ALL: 1, PENDING: 0, OVERDUE: 0, PAID: 1, SCHEDULED: 0, CANCELED: 0 },
    })
    service.updateCharge.mockResolvedValue(apiCharge({ status: 'PAID' }))
    renderWithProviders(<ChargesPage />)
    const menu = await openRowMenu('COB-2019-0001')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Editar' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Descrição'), ' (pago)')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() =>
      expect(service.updateCharge).toHaveBeenCalledWith('charge-old', {
        description: 'Aluguel outubro (pago)',
      }),
    )
  })

  it('cancels a charge only with a reason', async () => {
    service.cancelCharge.mockResolvedValue(apiCharge({ status: 'CANCELED' }))
    renderWithProviders(<ChargesPage />)
    const menu = await openRowMenu('COB-2026-0003')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Cancelar cobrança' }))
    const dialog = await screen.findByRole('dialog')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar cobrança' }))
    expect(
      await within(dialog).findByText('Informe o motivo (mínimo de 3 caracteres)'),
    ).toBeVisible()
    await userEvent.type(within(dialog).getByLabelText('Motivo do cancelamento'), 'Rescisão')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar cobrança' }))

    await waitFor(() =>
      expect(service.cancelCharge).toHaveBeenCalledWith('charge-3', { reason: 'Rescisão' }),
    )
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Cobrança cancelada', {
      variant: 'success',
    })
  })

  it('explains why a charge with movement cannot be deleted', async () => {
    service.deleteCharge.mockRejectedValue(apiError('CHARGE_HAS_MOVEMENT'))
    renderWithProviders(<ChargesPage />)
    const menu = await openRowMenu('COB-2026-0001')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Excluir' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }))

    await waitFor(() =>
      expect(mocks.enqueueSnackbar).toHaveBeenCalledWith(
        expect.stringContaining('nunca teve movimento'),
        { variant: 'error' },
      ),
    )
    expect(service.deleteCharge).toHaveBeenCalledWith('charge-1')
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it.each(['RENTER', 'PROPERTY_OWNER'])('is read-only for %s', async (role) => {
    mocks.session.role = role
    renderWithProviders(<ChargesPage />)
    await screen.findByText('Mariana Souza')

    expect(screen.queryByRole('button', { name: 'Nova cobrança' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ações / })).toBeNull()
    expect(screen.queryByText('A receber este mês')).toBeNull()
    expect(service.getSummary).not.toHaveBeenCalled()
  })

  it('shows only receivables to the renter', async () => {
    mocks.session.role = 'RENTER'
    renderWithProviders(<ChargesPage />)
    await screen.findByText('Mariana Souza')

    expect(screen.queryByRole('tab', { name: 'A pagar' })).toBeNull()
    expect(screen.getByText('Consulte as cobranças dos seus contratos.')).toBeVisible()
    expect(lastListCall()).toMatchObject({ type: 'RECEIVABLE' })
  })

  it('lets only the owner open the late payment charges', async () => {
    service.getLateFeeSettings.mockResolvedValue({
      lateFeeRate: 2,
      monthlyInterestRate: 1,
      updatedAt: null,
    })
    const { unmount } = renderWithProviders(<ChargesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Encargos por atraso' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Juros ao mês')
    unmount()

    for (const role of ['AGENT', 'RENTER']) {
      mocks.session.role = role
      const view = renderWithProviders(<ChargesPage />)
      await screen.findByText('Mariana Souza')
      expect(screen.queryByRole('button', { name: 'Encargos por atraso' })).toBeNull()
      view.unmount()
    }
  })
})

it('mostra ao locador as cobranças da imobiliária sem o menu de ações', async () => {
  service.listCharges.mockResolvedValue({
    ...listResponse(
      [
        apiListItem(),
        apiListItem({ id: 'agency-charge', code: 'COB-2026-0009', tenantId: 'agency' }),
      ],
      2,
    ),
    statusCounts: { ALL: 2, PENDING: 2, OVERDUE: 0, PAID: 0, SCHEDULED: 0, CANCELED: 0 },
  })
  renderWithProviders(<ChargesPage />)
  expect(await screen.findByText('COB-2026-0009')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Ações COB-2026-0001' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ações COB-2026-0009' })).not.toBeInTheDocument()
})

it('mostra na lista o valor atualizado com encargos e o valor original embaixo', async () => {
  service.listCharges.mockResolvedValue({
    ...listResponse(
      [
        apiListItem({
          status: 'OVERDUE',
          lateFees: {
            lateFeeRate: 2,
            monthlyInterestRate: 1,
            daysLate: 15,
            lateFee: 56,
            interest: 14,
            total: 2870,
            lateFeeWaived: false,
            interestWaived: false,
          },
        }),
      ],
      1,
    ),
    statusCounts: { ALL: 1, PENDING: 0, OVERDUE: 1, PAID: 0, SCHEDULED: 0, CANCELED: 0 },
  })
  renderWithProviders(<ChargesPage />)

  const row = (await screen.findByText('Mariana Souza')).closest('tr') as HTMLElement
  expect(row).toHaveTextContent('R$ 2.870,00')
  expect(row).toHaveTextContent('Original R$ 2.800,00')
})
