import { render, screen, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { useForm } from 'react-hook-form'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MaintenanceProviderPicker } from '../../components/MaintenanceProviderPicker'
import { MaintenanceProviderRatingPill } from '../../components/MaintenanceProviderRatingPill'
import { MaintenanceProviderRatingSummary } from '../../components/MaintenanceProviderRatingSummary'
import { MaintenanceProviderReviewsDialog } from '../../components/MaintenanceProviderReviewsDialog'
import { MaintenanceProvidersDialog } from '../../components/MaintenanceProvidersDialog'
import {
  useCreateMaintenanceProvider,
  useMaintenanceProviderOptions,
  useMaintenanceProviderReviews,
  useMaintenanceProviders,
  useUpdateMaintenanceProvider,
} from '../../hooks/use-maintenance-providers'
import type {
  MaintenanceProviderListItem,
  MaintenanceProviderReviews,
} from '../../types/maintenance-provider'
import type { MaintenanceWorkflowFormValues } from '../../types/maintenance-workflow'

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
vi.mock('../../hooks/use-maintenance-providers', () => ({
  useMaintenanceProviders: vi.fn(),
  useMaintenanceProviderOptions: vi.fn(),
  useMaintenanceProviderReviews: vi.fn(),
  useCreateMaintenanceProvider: vi.fn(),
  useUpdateMaintenanceProvider: vi.fn(),
}))

function provider(
  id: string,
  name: string,
  rating: MaintenanceProviderListItem['rating'],
): MaintenanceProviderListItem {
  return {
    id,
    name,
    active: true,
    phone: null,
    email: null,
    notes: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    rating,
  }
}

const unrated = { average: null, reviewCount: 0, reviewedTicketCount: 0, lowRatingAlert: false }
const flagged = provider('p-low', 'Faz Tudo Manutenção', {
  average: 2.14,
  reviewCount: 7,
  reviewedTicketCount: 5,
  lowRatingAlert: true,
})
const good = provider('p-good', 'Eletro Rápido', {
  average: 4.6,
  reviewCount: 2,
  reviewedTicketCount: 1,
  lowRatingAlert: false,
})
const fresh = provider('p-new', 'Hidro Fácil', unrated)

const reviews: MaintenanceProviderReviews = {
  rating: flagged.rating,
  criteria: [
    { criterion: 'QUALITY', average: 2, count: 3 },
    { criterion: 'DEADLINE', average: 1.5, count: 3 },
    { criterion: 'PRICE', average: 3, count: 3 },
    { criterion: 'SERVICE', average: 2.5, count: 4 },
    { criterion: 'RESOLUTION', average: null, count: 0 },
  ],
  comments: [
    {
      id: 'c1',
      authorRole: 'RENTER',
      comment: 'Atrasou dois dias.',
      score: 2,
      createdAt: '2026-12-18T15:00:00.000Z',
    },
    {
      id: 'c2',
      authorRole: 'OWNER',
      comment: 'Cobrou acima do combinado.',
      score: 1.7,
      createdAt: '2026-12-10T15:00:00.000Z',
    },
  ],
}

function mockReviews(state: Partial<ReturnType<typeof useMaintenanceProviderReviews>>) {
  vi.mocked(useMaintenanceProviderReviews).mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    ...state,
  } as unknown as ReturnType<typeof useMaintenanceProviderReviews>)
}

function PickerHarness() {
  const { control } = useForm<MaintenanceWorkflowFormValues>()
  return <MaintenanceProviderPicker control={control} ticketId="ticket-1" />
}

describe('maintenance provider ratings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockReviews({ data: reviews })
    vi.mocked(useMaintenanceProviders).mockReturnValue({
      data: { items: [flagged, good, fresh], page: 1, pageSize: 5, totalCount: 3 },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useMaintenanceProviders>)
    vi.mocked(useCreateMaintenanceProvider).mockReturnValue({
      isPending: false,
    } as unknown as ReturnType<typeof useCreateMaintenanceProvider>)
    vi.mocked(useUpdateMaintenanceProvider).mockReturnValue({
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateMaintenanceProvider>)
  })

  it('shows the average in a pill and the rated tickets with the low rating streak in the summary', () => {
    const { rerender, container } = render(
      <>
        <MaintenanceProviderRatingPill rating={flagged.rating} />
        <MaintenanceProviderRatingSummary rating={flagged.rating} />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Nota média 2,1' })).toHaveTextContent('2,1')
    expect(screen.getByText('5 chamados avaliados')).toBeInTheDocument()
    expect(screen.getByText('Notas baixas seguidas')).toBeInTheDocument()

    rerender(
      <>
        <MaintenanceProviderRatingPill rating={good.rating} />
        <MaintenanceProviderRatingSummary rating={good.rating} />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Nota média 4,6' })).toBeInTheDocument()
    expect(screen.getByText('1 chamado avaliado')).toBeInTheDocument()
    expect(screen.queryByText('Notas baixas seguidas')).not.toBeInTheDocument()

    rerender(
      <>
        <MaintenanceProviderRatingPill rating={unrated} />
        <MaintenanceProviderRatingSummary rating={unrated} />
      </>,
    )
    expect(container).toHaveTextContent(/^Sem nota$/)

    rerender(
      <>
        <MaintenanceProviderRatingPill rating={null} />
        <MaintenanceProviderRatingSummary rating={null} />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('opens the ratings of a provider from the catalog only when it has ratings', async () => {
    const user = setupUser()
    render(<MaintenanceProvidersDialog open onClose={vi.fn()} />)
    expect(screen.getAllByRole('button', { name: 'Ver avaliações' })).toHaveLength(2)
    expect(screen.getByText('Sem nota')).toBeInTheDocument()
    expect(screen.getByText('FT')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Ver avaliações' })[0])
    const dialog = screen.getByRole('dialog', { name: 'Avaliações de Faz Tudo Manutenção' })
    expect(useMaintenanceProviderReviews).toHaveBeenCalledWith('p-low')
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(
      screen.queryByRole('dialog', { name: 'Avaliações de Faz Tudo Manutenção' }),
    ).not.toBeInTheDocument()
  })

  it('shows the averages by criterion, the alert and the latest comments without the author name', () => {
    render(<MaintenanceProviderReviewsDialog provider={flagged} onClose={vi.fn()} />)
    expect(screen.getByText('2,1')).toBeInTheDocument()
    expect(screen.getByText('5 chamados avaliados · 7 avaliações')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('As 2 últimas avaliações foram baixas')
    expect(screen.getByRole('progressbar', { name: 'Prazo' })).toHaveAttribute(
      'aria-valuenow',
      '30',
    )
    expect(screen.getByRole('progressbar', { name: 'Resolução' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    )
    expect(screen.getByText('Notas baixas seguidas')).toBeInTheDocument()
    const [renterComment, ownerComment] = screen
      .getAllByText(/Atrasou dois dias\.|Cobrou acima do combinado\./)
      .map((text) => within(text.parentElement as HTMLElement))
    expect(renterComment.getByText('Inquilino')).toBeInTheDocument()
    expect(renterComment.getByText('18/12/2026')).toBeInTheDocument()
    expect(renterComment.getByRole('img', { name: 'Nota média 2,0' })).toBeInTheDocument()
    expect(ownerComment.getByText('Imobiliária')).toBeInTheDocument()
    expect(ownerComment.getByText('10/12/2026')).toBeInTheDocument()
    expect(ownerComment.getByRole('img', { name: 'Nota média 1,7' })).toBeInTheDocument()
  })

  it('explains an unrated provider and lets the person retry a failed load', async () => {
    const user = setupUser()
    mockReviews({ data: { rating: unrated, criteria: [], comments: [] } })
    const { unmount } = render(
      <MaintenanceProviderReviewsDialog provider={fresh} onClose={vi.fn()} />,
    )
    expect(screen.getByText('Este prestador ainda não tem avaliações.')).toBeInTheDocument()
    expect(screen.queryByText('Por critério')).not.toBeInTheDocument()
    unmount()

    const refetch = vi.fn()
    mockReviews({ isError: true, refetch })
    render(<MaintenanceProviderReviewsDialog provider={fresh} onClose={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('shows the rating next to each provider in the ticket picker and marks the best rated first', async () => {
    const user = setupUser()
    vi.mocked(useMaintenanceProviderOptions).mockReturnValue({
      data: { pages: [{ items: [good, flagged, fresh], page: 1, pageSize: 5, totalCount: 3 }] },
      isFetching: false,
      isError: false,
      hasNextPage: false,
    } as unknown as ReturnType<typeof useMaintenanceProviderOptions>)
    render(<PickerHarness />)
    await user.click(screen.getByRole('button', { name: 'Abrir opções' }))
    const options = screen.getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'EREletro RápidoMelhor nota1 chamado avaliado4,6',
      'FTFaz Tudo ManutençãoNotas baixas seguidas·5 chamados avaliados2,1',
      'HFHidro FácilSem nota',
    ])
    expect(screen.getAllByText('Melhor nota')).toHaveLength(1)
  })

  it('does not mark the first provider as best rated when it has the low rating alert', async () => {
    const user = setupUser()
    vi.mocked(useMaintenanceProviderOptions).mockReturnValue({
      data: { pages: [{ items: [flagged, good], page: 1, pageSize: 5, totalCount: 2 }] },
      isFetching: false,
      isError: false,
      hasNextPage: false,
    } as unknown as ReturnType<typeof useMaintenanceProviderOptions>)
    render(<PickerHarness />)
    await user.click(screen.getByRole('button', { name: 'Abrir opções' }))
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(screen.queryByText('Melhor nota')).not.toBeInTheDocument()
  })
})
