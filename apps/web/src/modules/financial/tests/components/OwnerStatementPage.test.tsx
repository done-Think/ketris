import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/test/render'

import { OwnerStatementPage } from '../../components/OwnerStatementPage'
import type { ApiOwnerStatement } from '../../types/service'
import { monthKey, recentMonths } from '../../utils/month'
import { apiError } from '../fixtures/api-error'

const mocks = vi.hoisted(() => ({
  session: { user: { id: 'owner' }, tenantId: 'tenant', role: 'PROPERTY_OWNER' },
  enqueueSnackbar: vi.fn(),
}))
vi.mock('../../services/financial-service', async () => ({
  financialService: (await import('../fixtures/mocks')).financialServiceMock,
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.enqueueSnackbar }) }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: mocks.session, status: 'authenticated' }),
}))

const { financialServiceMock: service } = await import('../fixtures/mocks')
const currentMonth = monthKey(new Date())
const previousMonth = recentMonths(currentMonth, 2)[1]
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T12:00:00Z`),
  )
const money = { normalizer: (value: string) => value.replace(/\s/g, ' ') }
const zero = { rent: 0, lateFees: 0, received: 0, open: 0 }

function statement(overrides: Partial<ApiOwnerStatement> = {}): ApiOwnerStatement {
  return {
    month: currentMonth,
    properties: [
      {
        propertyId: 'property-a',
        propertyTitle: 'Apartamento Centro',
        propertyAddress: 'Rua A, Centro, São Paulo',
        agencyName: 'Imobiliária Parceira',
        contracts: [{ id: 'contract-a', code: 'CTR-2026-0001' }],
        received: [
          {
            chargeId: 'charge-a',
            code: 'COB-2026-0001',
            contractCode: 'CTR-2026-0001',
            dueDate: '2026-11-10',
            paidAt: '2026-11-15',
            rent: 3000,
            lateFees: 65,
            received: 3065,
          },
        ],
        open: [],
        totals: { rent: 3000, lateFees: 65, received: 3065, open: 0 },
      },
      {
        propertyId: 'property-b',
        propertyTitle: 'Casa Jardim',
        propertyAddress: null,
        agencyName: 'Imobiliária Parceira',
        contracts: [{ id: 'contract-b', code: 'CTR-2026-0002' }],
        received: [],
        open: [
          {
            chargeId: 'charge-b',
            code: 'COB-2026-0002',
            contractCode: 'CTR-2026-0002',
            dueDate: '2026-11-12',
            amount: 2000,
            status: 'OVERDUE',
          },
        ],
        totals: { ...zero, open: 2000 },
      },
    ],
    totals: { rent: 3000, lateFees: 65, received: 3065, open: 2000 },
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  service.getOwnerStatement.mockResolvedValue(statement())
})

describe('OwnerStatementPage', () => {
  it('shows each property in its own block and the total of the month', async () => {
    renderWithProviders(<OwnerStatementPage />)

    const apartment = await screen.findByRole('region', { name: 'Apartamento Centro' })
    const house = screen.getByRole('region', { name: 'Casa Jardim' })
    expect(within(apartment).getByText('COB-2026-0001')).toBeVisible()
    expect(within(apartment).getAllByText('R$ 3.065,00', money)).toHaveLength(2)
    expect(within(apartment).getByText('Administrado por Imobiliária Parceira')).toBeVisible()
    expect(within(house).getByText('Atrasada')).toBeVisible()
    expect(within(house).getByText('Nenhum pagamento neste mês.')).toBeVisible()
    expect(screen.getAllByText('R$ 3.065,00', money).length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText('R$ 2.000,00', { ...money, selector: 'p' })).toBeVisible()
    expect(service.getOwnerStatement).toHaveBeenCalledWith(currentMonth)
  })

  it('links the contract, the charge and the maintenance requests of the property', async () => {
    renderWithProviders(<OwnerStatementPage />)

    const apartment = await screen.findByRole('region', { name: 'Apartamento Centro' })
    expect(within(apartment).getByRole('link', { name: 'Contrato CTR-2026-0001' })).toHaveAttribute(
      'href',
      '/dashboard/contracts/contract-a',
    )
    expect(within(apartment).getByRole('link', { name: 'COB-2026-0001' })).toHaveAttribute(
      'href',
      '/dashboard/finance/charges/charge-a',
    )
    expect(within(apartment).getByRole('link', { name: 'Ver chamados' })).toHaveAttribute(
      'href',
      '/dashboard/maintenance',
    )
  })

  it('loads the statement of another month', async () => {
    renderWithProviders(<OwnerStatementPage />)
    await userEvent.click(await screen.findByRole('button', { name: monthLabel(currentMonth) }))
    await userEvent.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', {
        name: monthLabel(previousMonth),
      }),
    )

    expect(service.getOwnerStatement).toHaveBeenLastCalledWith(previousMonth)
  })

  it('explains the page when the owner has no property in the month', async () => {
    service.getOwnerStatement.mockResolvedValue(statement({ properties: [], totals: zero }))
    renderWithProviders(<OwnerStatementPage />)

    expect(await screen.findByText('Nenhum imóvel neste mês')).toBeVisible()
  })

  it('offers to try again when the statement does not load', async () => {
    service.getOwnerStatement.mockRejectedValueOnce(apiError('INTERNAL_ERROR', 500))
    renderWithProviders(<OwnerStatementPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o extrato. Tente novamente.',
    )
    service.getOwnerStatement.mockResolvedValue(statement())
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByRole('region', { name: 'Apartamento Centro' })).toBeVisible()
  })

  it('downloads the statement of the chosen month as PDF and CSV', async () => {
    const file = new Blob(['%PDF-'])
    const createObjectURL = vi.fn(() => 'blob:statement')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    service.exportOwnerStatement.mockResolvedValue(file)
    renderWithProviders(<OwnerStatementPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Baixar PDF' }))
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole('button', { name: 'Baixar CSV' }))
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2))

    expect(service.exportOwnerStatement).toHaveBeenNthCalledWith(1, {
      month: currentMonth,
      locale: 'pt-BR',
      format: 'pdf',
    })
    expect(service.exportOwnerStatement).toHaveBeenNthCalledWith(2, {
      month: currentMonth,
      locale: 'pt-BR',
      format: 'csv',
    })
    expect(createObjectURL).toHaveBeenCalledWith(file)
    expect(click.mock.contexts.map((link) => (link as HTMLAnchorElement).download)).toEqual([
      `extrato-proprietario-${currentMonth}.pdf`,
      `extrato-proprietario-${currentMonth}.csv`,
    ])
    click.mockRestore()
    vi.unstubAllGlobals()
  })

  it('tells the owner when the download fails', async () => {
    service.exportOwnerStatement.mockRejectedValue(apiError('INTERNAL_ERROR', 500))
    renderWithProviders(<OwnerStatementPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Baixar CSV' }))

    await waitFor(() =>
      expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Não foi possível baixar o extrato.', {
        variant: 'error',
      }),
    )
  })

  it('downloads the income report of the chosen calendar year', async () => {
    const previousYear = Number(currentMonth.slice(0, 4)) - 1
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:report'), revokeObjectURL: vi.fn() }),
    )
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    service.downloadOwnerIncomeReport.mockResolvedValue(new Blob(['%PDF-']))
    renderWithProviders(<OwnerStatementPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Informe de rendimentos' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(3)
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: `Ano-calendário ${previousYear}` }),
    )

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    expect(service.downloadOwnerIncomeReport).toHaveBeenCalledWith({
      year: previousYear,
      locale: 'pt-BR',
    })
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      `informe-rendimentos-${previousYear}.pdf`,
    )
    click.mockRestore()
    vi.unstubAllGlobals()
  })

  it('tells the owner when the income report does not download', async () => {
    service.downloadOwnerIncomeReport.mockRejectedValue(apiError('INTERNAL_ERROR', 500))
    renderWithProviders(<OwnerStatementPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Informe de rendimentos' }))
    await userEvent.click(within(await screen.findByRole('menu')).getAllByRole('menuitem')[0])

    await waitFor(() =>
      expect(mocks.enqueueSnackbar).toHaveBeenCalledWith(
        'Não foi possível baixar o informe de rendimentos.',
        { variant: 'error' },
      ),
    )
  })
})
