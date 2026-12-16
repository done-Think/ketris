import { AxiosError } from 'axios'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { ContractsDashboardPage } from '../../components/ContractsDashboardPage'
import { ContractDetailDashboardPage } from '../../components/ContractDetailDashboardPage'
import { ContractsCreatePage } from '../../components/ContractsCreatePage'
import { ContractsEmptyState } from '../../components/ContractsEmptyState'
import { contractsService } from '../../services/contracts-service'
import { apiContractFixture } from '../fixtures/contract'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'agency', user: { id: 'manager' }, role: 'OWNER' } }),
}))
vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
afterEach(() => vi.restoreAllMocks())
function show(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>)
}
const summary = { total: 26, active: 10, expiring30: 3, expiring90: 7, closed: 2 }

it('uses server pagination and keeps the full indicators when the filter is selected', async () => {
  const list = vi
    .spyOn(contractsService, 'list')
    .mockResolvedValue({ items: [], totalCount: 26, summary })
  show(<ContractsDashboardPage />)
  await waitFor(() =>
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 5 })),
  )
  expect(await screen.findByText('3')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Vencendo/ }))
  await waitFor(() =>
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: 'NEXT_90_DAYS', page: 1 }),
    ),
  )
  expect(await screen.findByText('3')).toBeInTheDocument()
  expect(screen.getByText(/Vencendo em 30d/)).toBeInTheDocument()
})

it('shows a recoverable error in the detail for a network failure without showing 404', async () => {
  vi.spyOn(contractsService, 'get').mockRejectedValue(new AxiosError('Network error'))
  show(<ContractDetailDashboardPage contractId="contract" />)
  expect(await screen.findByText('Não foi possível carregar o contrato.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled()
})

it('renders real data and actions, removing edit after the first signature', async () => {
  const contract = apiContractFixture()
  contract.parties[0].signatureStatus = 'SIGNED'
  contract.parties[0].signatureMethod = 'MANUAL'
  vi.spyOn(contractsService, 'get').mockResolvedValue(contract)
  vi.spyOn(contractsService, 'history').mockResolvedValue({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 10,
  })
  show(<ContractDetailDashboardPage contractId="contract" />)
  expect(await screen.findByRole('heading', { name: /Contrato #0001/ })).toBeInTheDocument()
  expect(screen.getByText('Apartamento')).toBeInTheDocument()
  expect(screen.getByText('Registro manual')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Cancelar contrato' })).toBeEnabled()
  expect(
    screen.queryByRole('button', { name: /Enviar assinatura|Duplicar|Copiar link/ }),
  ).not.toBeInTheDocument()
})

it('does not allow moving the contract wizard forward without a selected accepted proposal', async () => {
  vi.spyOn(contractsService, 'opportunities').mockResolvedValue({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 25,
  })
  show(<ContractsCreatePage />)
  fireEvent.click(screen.getByRole('button', { name: 'Próximo passo' }))
  expect(await screen.findByText('Selecione a oportunidade aceita')).toBeInTheDocument()
  expect(screen.queryByLabelText('Nome do locador')).not.toBeInTheDocument()
})

it('shows the real create action in the empty state only when authorized', () => {
  const create = vi.fn()
  const { rerender } = render(<ContractsEmptyState onCreateContract={create} />)
  fireEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
  expect(create).toHaveBeenCalledOnce()
  rerender(<ContractsEmptyState />)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('shows the agency the landlord link button and confirms by the party e-mail', async () => {
  vi.spyOn(contractsService, 'get').mockResolvedValue(apiContractFixture({ status: 'ACTIVE' }))
  vi.spyOn(contractsService, 'history').mockResolvedValue({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 10,
  })
  const link = vi
    .spyOn(contractsService, 'linkParty')
    .mockResolvedValue({ partyId: 'party-owner', userId: 'landlord' })
  show(<ContractDetailDashboardPage contractId="contract" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar vínculo do locador' }))
  expect(
    screen.getByText(/O dono do imóvel vai acompanhar este contrato.*owner@example\.test/),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      /dono cadastrado pela imobiliária já acompanha pelo imóvel e não precisa dele/,
    ),
  ).toBeInTheDocument()
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Confirmar vínculo do locador',
    }),
  )
  await waitFor(() =>
    expect(link).toHaveBeenCalledWith('contract', 'party-owner', 'owner@example.test'),
  )
})
