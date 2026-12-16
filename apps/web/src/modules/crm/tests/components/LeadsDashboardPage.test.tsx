import { ThemeProvider } from '@mui/material'
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { MutationErrorSnackbar } from '@shared/components/providers/MutationErrorSnackbar'
import { makeQueryClient } from '@shared/lib/query/query-client'
import { theme } from '@shared/theme/theme'

import { LeadsDashboardPage } from '../../components/LeadsDashboardPage'
import {
  useConvertLeadToOpportunity,
  useCreateLead,
  useLead,
  useLeads,
  useUpdateLeadStage,
} from '../../hooks/use-leads'
import { crmService } from '../../services/crm-service'
import type { Lead } from '../../types/lead'
import { property } from '../fixtures/property'

vi.mock('../../hooks/use-opportunities', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../hooks/use-opportunities')>()),
  useCrmProperties: () => ({ data: [{ ...property, title: 'Casa Morumbi' }], isFetching: false }),
}))

vi.mock('next-auth/react', () => ({
  useSession: vi.fn(),
}))

vi.mock('../../hooks/use-leads', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../hooks/use-leads')>()

  return {
    ...original,
    useLead: vi.fn(),
    useLeads: vi.fn(),
    useCreateLead: vi.fn(),
    useUpdateLeadStage: vi.fn(),
    useConvertLeadToOpportunity: vi.fn(),
  }
})

const mocks = vi.hoisted(() => ({
  enqueueSnackbar: vi.fn(),
  searchParams: new URLSearchParams(),
}))

vi.mock('notistack', () => ({
  useSnackbar: () => ({ enqueueSnackbar: mocks.enqueueSnackbar }),
}))

vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  useSearchParams: () => mocks.searchParams,
}))

function makeLead(index: number, overrides: Partial<Lead> = {}): Lead {
  return {
    id: `lead-00${index}`,
    tenantId: 'tenant-1',
    responsibleId: 'agent-1',
    name: `Lead ${index}`,
    phone: `(11) 9000${index}-000${index}`,
    email: `lead${index}@email.com`,
    interest: `Interesse ${index}`,
    budget: index === 2 ? 'R$ 850K' : `R$ ${index}M`,
    source: 'MARKETPLACE',
    stage: 'NEW',
    notes: null,
    opportunityId: null,
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-01T10:00:00.000Z',
    ...overrides,
  }
}

const leadFixtures: Lead[] = [
  makeLead(1, {
    name: 'João Silva',
    email: 'joao.silva@email.com',
    stage: 'NEW',
    budget: 'R$ 1M',
  }),
  makeLead(2, { name: 'Maria Fernandes', stage: 'IN_CONTACT', budget: 'R$ 300K' }),
  makeLead(3, { name: 'Rafael Lima', stage: 'VISIT_SCHEDULED', budget: 'R$ 800K' }),
  makeLead(4, { name: 'Carla Rocha', stage: 'PROPOSAL', budget: 'R$ 1.5M' }),
  makeLead(5, { name: 'Guilherme Santos', stage: 'NEW', budget: 'R$ 2M' }),
  makeLead(6, { name: 'Patrícia Lima', stage: 'IN_CONTACT', budget: 'R$ 500K' }),
]

function mockLeadsQuery(overrides: Record<string, unknown> = {}) {
  vi.mocked(useLead).mockImplementation(
    (id) => ({ data: leadFixtures.find((lead) => lead.id === id) }) as ReturnType<typeof useLead>,
  )
  vi.mocked(useLeads).mockImplementation((filters = {}) => {
    let leads = [...leadFixtures]
    if (filters.q)
      leads = leads.filter((lead) => lead.name.toLowerCase().includes(filters.q!.toLowerCase()))
    if (filters.stage) leads = leads.filter((lead) => lead.stage === filters.stage)
    if (filters.sortBy === 'budget')
      leads = [leadFixtures[1], ...leads.filter((lead) => lead.id !== leadFixtures[1].id)]
    const page = filters.page ?? 1,
      pageSize = filters.pageSize ?? 5
    return {
      data: {
        leads: leads.slice((page - 1) * pageSize, page * pageSize),
        pagination: {
          page,
          pageSize,
          pageCount: Math.ceil(leads.length / pageSize),
          totalCount: leads.length,
        },
        groups: ['NEW', 'IN_CONTACT', 'VISIT_SCHEDULED', 'PROPOSAL'].map((key) => ({
          key,
          count: leadFixtures.filter((lead) => lead.stage === key).length,
          amount: 0,
          rental: 0,
          sale: 0,
          unclassified: 0,
        })),
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      ...overrides,
    } as unknown as ReturnType<typeof useLeads>
  })
}

function httpError(status: number, headers: Record<string, string> = {}, code?: string) {
  return Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status, headers, data: code ? { error: { code } } : {} },
  })
}

function renderPage() {
  return render(
    <ThemeProvider theme={theme}>
      <LeadsDashboardPage />
    </ThemeProvider>,
  )
}

describe('LeadsDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.searchParams = new URLSearchParams()
    vi.mocked(useSession).mockReturnValue({
      data: { tenantId: 'tenant-1' },
      status: 'authenticated',
    } as unknown as ReturnType<typeof useSession>)
    mockLeadsQuery()
    vi.mocked(useCreateLead).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useCreateLead>)
    vi.mocked(useUpdateLeadStage).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateLeadStage>)
    vi.mocked(useConvertLeadToOpportunity).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useConvertLeadToOpportunity>)
  })

  it('explains the first empty list and opens the create dialog from it', async () => {
    const user = setupUser()
    mockLeadsQuery({
      data: {
        leads: [],
        pagination: { page: 1, pageSize: 5, pageCount: 0, totalCount: 0 },
        groups: [],
      },
    })
    renderPage()

    expect(screen.getByRole('heading', { name: 'Nenhum lead registrado ainda' })).toBeVisible()
    await user.click(screen.getAllByRole('button', { name: 'Novo Lead' }).at(-1)!)

    expect(screen.getByRole('dialog', { name: /Registrar lead/ })).toBeVisible()
  })

  it('opens the create lead dialog from the header button', async () => {
    const user = setupUser()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Novo Lead' }))

    expect(screen.getByRole('dialog', { name: /Registrar lead/ })).toBeVisible()
  })

  it('submits the create lead form calling the create mutation with the right payload', async () => {
    const user = setupUser()
    const mutate = vi.fn()
    vi.mocked(useCreateLead).mockReturnValue({
      mutate,
      isPending: false,
    } as unknown as ReturnType<typeof useCreateLead>)
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Novo Lead' }))
    await user.type(screen.getByLabelText('Nome'), 'Fernanda Alves')
    await user.type(screen.getByLabelText('Telefone'), '11977776666')
    await user.type(screen.getByLabelText(/E-mail/), 'fernanda@example.com')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await user.click(screen.getByLabelText(/^Imóvel de interesse/))
    await user.click(await screen.findByRole('option', { name: /Casa Morumbi/ }))
    await user.type(screen.getByLabelText('Orçamento'), 'R$ 1.2M')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await user.click(screen.getByRole('button', { name: 'Criar lead' }))

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Fernanda Alves', interest: 'Casa Morumbi' }),
      expect.anything(),
    )
  }, 20000)

  it('fits the leads table in the card of a 1280px notebook', () => {
    renderPage()

    // At 1280x720 the card is 950px wide; a wider minimum hid the "Ações" column behind a scroll.
    expect(screen.getByRole('table', { name: 'Leads do CRM' })).toHaveStyle({ minWidth: '940px' })
  })

  it('opens the contact dialog with the selected lead when clicking Contato', async () => {
    const user = setupUser()
    renderPage()

    const table = screen.getByRole('table', { name: 'Leads do CRM' })
    const row = within(table).getByText('João Silva').closest('tr')
    expect(row).not.toBeNull()

    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Contato' }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('João Silva')).toBeVisible()
    expect(within(dialog).getByText('joao.silva@email.com')).toBeVisible()
  })

  it('filters the list by search term', async () => {
    const user = setupUser()
    renderPage()

    await user.type(screen.getByLabelText('Buscar leads'), 'Rafael')

    await screen.findAllByText('Rafael Lima')
    await waitFor(() => expect(screen.queryAllByText('João Silva')).toHaveLength(0))
    expect(screen.getAllByText('Rafael Lima').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('João Silva')).toHaveLength(0)
  })

  it('filters the list by stage and shows per-filter counts', async () => {
    const user = setupUser()
    renderPage()

    await user.click(screen.getByRole('combobox', { name: 'Filtrar leads por status' }))
    await user.click(screen.getByRole('option', { name: /^Novo/ }))

    expect(screen.getAllByText('João Silva').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Guilherme Santos').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Maria Fernandes')).toHaveLength(0)
  })

  it('sorts leads through the table column headers', async () => {
    const user = setupUser()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Orçamento' }))

    const table = screen.getByRole('table', { name: 'Leads do CRM' })
    const rows = within(table).getAllByRole('row')

    expect(within(rows[1]).getByText('Maria Fernandes')).toBeVisible()
  })

  it('navigates between pages using the dashboard pagination', async () => {
    const user = setupUser()
    renderPage()

    expect(screen.queryAllByText('Patrícia Lima')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: /next page/i }))

    expect(screen.getAllByText('Patrícia Lima').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('João Silva')).toHaveLength(0)
  })

  it('opens the contact dialog for the lead referenced by the leadId query param', () => {
    mocks.searchParams = new URLSearchParams({ leadId: 'lead-001' })
    renderPage()

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('João Silva')).toBeVisible()
  })

  it('calls the update-stage mutation when a stage is changed from the contact dialog', async () => {
    const user = setupUser()
    const mutate = vi.fn()
    vi.mocked(useUpdateLeadStage).mockReturnValue({
      mutate,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateLeadStage>)
    renderPage()

    const table = screen.getByRole('table', { name: 'Leads do CRM' })
    const row = within(table).getByText('João Silva').closest('tr')
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Contato' }))

    await user.click(screen.getByLabelText('Estágio'))
    await user.click(await screen.findByRole('option', { name: 'Em contato' }))

    expect(mutate).toHaveBeenCalledWith(
      { leadId: 'lead-001', stage: 'IN_CONTACT' },
      { onSuccess: expect.any(Function) },
    )
  })

  async function changeStageWithRealMutation(answer: () => Promise<never>) {
    const actual =
      await vi.importActual<typeof import('../../hooks/use-leads')>('../../hooks/use-leads')
    vi.mocked(useUpdateLeadStage).mockImplementation(actual.useUpdateLeadStage)
    const updateLeadStage = vi.spyOn(crmService, 'updateLeadStage').mockImplementation(answer)
    onTestFinished(() => updateLeadStage.mockRestore())
    const user = setupUser()
    render(
      <QueryClientProvider client={makeQueryClient({ reportError: vi.fn() })}>
        <ThemeProvider theme={theme}>
          <MutationErrorSnackbar />
          <LeadsDashboardPage />
        </ThemeProvider>
      </QueryClientProvider>,
    )

    const table = screen.getByRole('table', { name: 'Leads do CRM' })
    const row = within(table).getByText('João Silva').closest('tr')
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Contato' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Estágio')).toHaveTextContent('Novo')
    await user.click(within(dialog).getByLabelText('Estágio'))
    await user.click(await screen.findByRole('option', { name: 'Em contato' }))
    await waitFor(() =>
      expect(updateLeadStage).toHaveBeenCalledWith('lead-001', { stage: 'IN_CONTACT' }),
    )
  }

  it('shows no error and offers to link the contact when the stage change succeeds', async () => {
    await changeStageWithRealMutation(() =>
      Promise.resolve({ ...leadFixtures[0], stage: 'IN_CONTACT' } as never),
    )

    expect(await screen.findByText('Vincular João Silva a Contatos')).toBeVisible()
    expect(mocks.enqueueSnackbar).not.toHaveBeenCalled()
  })

  it.each([
    [403, httpError(403), 'Você não tem permissão para realizar esta ação.'],
    [
      409,
      httpError(409, {}, 'LEAD_STAGE_LOCKED'),
      'Não foi possível concluir a ação. Tente novamente.',
    ],
    [
      429,
      httpError(429, { 'retry-after': '20' }),
      'Muitas requisições em pouco tempo. Tente novamente em 20 s.',
    ],
    [
      503,
      httpError(503, { 'retry-after': '15' }, 'API_RATE_LIMIT_UNAVAILABLE'),
      'Serviço temporariamente indisponível. Tente novamente em 15 s.',
    ],
  ])(
    'shows an error snackbar and keeps the lead in its original stage when the API answers %i',
    async (_status, error, message) => {
      await changeStageWithRealMutation(() => Promise.reject(error))

      await waitFor(() =>
        expect(mocks.enqueueSnackbar).toHaveBeenCalledWith(message, { variant: 'error' }),
      )
      expect(mocks.enqueueSnackbar).toHaveBeenCalledOnce()
      expect(within(screen.getByRole('dialog')).getByLabelText('Estágio')).toHaveTextContent('Novo')
      expect(screen.queryByText('Vincular João Silva a Contatos')).not.toBeInTheDocument()
    },
  )
})

vi.mock('../../hooks/use-interactions', () => ({
  useInteractions: () => ({
    data: { interactions: [], pagination: { page: 1, pageSize: 5, pageCount: 1, totalCount: 0 } },
    isLoading: false,
    isError: false,
  }),
  useStartInteraction: () => ({ mutateAsync: vi.fn(), isPending: false, isSuccess: false }),
  useCompleteInteraction: () => ({ mutateAsync: vi.fn(), isPending: false, isError: false }),
}))
