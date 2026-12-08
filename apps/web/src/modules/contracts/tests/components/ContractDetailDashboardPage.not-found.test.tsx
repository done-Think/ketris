import { AxiosError, AxiosHeaders } from 'axios'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { notFound } from 'next/navigation'
import { afterEach, expect, it, vi } from 'vitest'
import { ContractDetailDashboardPage } from '../../components/ContractDetailDashboardPage'
import { contractsService } from '../../services/contracts-service'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'agency', user: { id: 'agent' }, role: 'AGENT' } }),
}))
vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  notFound: vi.fn(),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
afterEach(() => vi.clearAllMocks())

function httpError(status: number) {
  return new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: { code: 'CONTRACT_NOT_FOUND', message: 'Contrato não encontrado.' } },
  })
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ContractDetailDashboardPage contractId="another-broker-contract" />
    </QueryClientProvider>,
  )
}

it('opens the not found page for a contract of another broker or agency', async () => {
  vi.spyOn(contractsService, 'get').mockRejectedValue(httpError(404))

  show()

  await waitFor(() => expect(notFound).toHaveBeenCalled())
})

it('does not treat a server failure as not found', async () => {
  vi.spyOn(contractsService, 'get').mockRejectedValue(httpError(500))

  show()

  expect(await screen.findByText('Não foi possível carregar o contrato.')).toBeInTheDocument()
  expect(notFound).not.toHaveBeenCalled()
})
