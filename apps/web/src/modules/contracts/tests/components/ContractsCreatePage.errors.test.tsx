import { AxiosError, AxiosHeaders } from 'axios'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContractsCreatePage } from '../../components/ContractsCreatePage'
import { contractsService } from '../../services/contracts-service'
import type { ContractOpportunity } from '../../types/service'

const snackbar = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'agency', user: { id: 'manager' }, role: 'OWNER' } }),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: snackbar }) }))
afterEach(() => {
  vi.restoreAllMocks()
  snackbar.mockReset()
})

const opportunity: ContractOpportunity = {
  id: 'opportunity',
  leadName: 'Renata Lima',
  leadEmail: 'renata@example.test',
  leadPhone: '11999999999',
  propertyId: 'property',
  propertyTitle: 'Apartamento Centro',
  propertyAddress: 'Rua Um',
  proposedValue: 2300.45,
  owner: { id: 'owner', name: 'Otávio Reis', email: 'otavio@example.test', phone: '11988888888' },
}

function apiError(status: number, code: string) {
  return new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: { code, message: 'server message' } },
  })
}

function input(container: HTMLElement, name: string) {
  return container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
}

async function choose(container: HTMLElement, name: string, option: RegExp) {
  fireEvent.mouseDown(within(input(container, name).parentElement!).getByRole('combobox'))
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

async function fillUntilReview() {
  vi.spyOn(contractsService, 'opportunities').mockResolvedValue({
    items: [opportunity],
    totalCount: 1,
    page: 1,
    pageSize: 25,
  })
  const user = userEvent.setup({ delay: null })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { container } = render(
    <QueryClientProvider client={client}>
      <ContractsCreatePage />
    </QueryClientProvider>,
  )
  await user.type(screen.getByRole('combobox'), 'Renata')
  await user.click(await screen.findByRole('option', { name: /Renata Lima/ }))
  await user.click(screen.getByRole('button', { name: 'Próximo passo' }))
  await waitFor(() => expect(input(container, 'ownerName')).toHaveValue('Otávio Reis'))
  await user.type(input(container, 'ownerCpf'), '52998224725')
  await user.type(input(container, 'tenantCpf'), '98765432100')
  await user.click(screen.getByRole('button', { name: 'Próximo passo' }))
  await user.clear(input(container, 'amount'))
  await user.type(input(container, 'amount'), '230045')
  await user.type(input(container, 'dueDay'), '05')
  await user.type(input(container, 'startDate'), '01012031')
  await user.type(input(container, 'endDate'), '01012032')
  await choose(container, 'guaranteeType', /^Caução$/)
  await choose(container, 'adjustmentIndex', /^IPCA$/)
  await user.click(screen.getByRole('button', { name: 'Próximo passo' }))
  expect(await screen.findByText(/2\.300,45/)).toBeInTheDocument()
  return { user, container }
}

describe('ContractsCreatePage when creating fails', () => {
  it.each([
    [
      409,
      'CONTRACT_OPPORTUNITY_ALREADY_HAS_CONTRACT',
      'Esta proposta já tem contrato. Selecione outra.',
    ],
    [422, 'VALIDATION_ERROR', 'Não foi possível concluir a operação. Tente novamente.'],
    [500, 'INTERNAL_ERROR', 'Não foi possível concluir a operação. Tente novamente.'],
  ])(
    'shows the error for %i, keeps the filled data and lets the user try again',
    async (status, code, message) => {
      const create = vi
        .spyOn(contractsService, 'create')
        .mockRejectedValueOnce(apiError(status, code))
      const { user } = await fillUntilReview()

      await user.click(screen.getByRole('button', { name: 'Gerar contrato' }))

      await waitFor(() => expect(snackbar).toHaveBeenCalledWith(message, { variant: 'error' }))
      expect(screen.getByText(/2\.300,45/)).toBeInTheDocument()
      expect(screen.getByText('Renata Lima')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Gerar contrato' })).toBeEnabled()
      expect(create).toHaveBeenCalledTimes(1)
      expect(create.mock.calls[0][0]).toMatchObject({
        opportunityId: 'opportunity',
        amount: 2300.45,
      })
    },
    20000,
  )

  it('sends the contract only once when the button is clicked twice while saving', async () => {
    let reject!: (error: unknown) => void
    const create = vi
      .spyOn(contractsService, 'create')
      .mockImplementation(() => new Promise((_, rejectCreate) => (reject = rejectCreate)))
    await fillUntilReview()
    const submit = screen.getByRole('button', { name: 'Gerar contrato' })

    fireEvent.click(submit)
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: 'Gerar contrato' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    reject(apiError(500, 'INTERNAL_ERROR'))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Gerar contrato' })).toBeEnabled(),
    )
    expect(create).toHaveBeenCalledTimes(1)
  }, 20000)
})
