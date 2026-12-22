import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MaintenanceTicketReviewCard } from '../../components/ticket-detail/MaintenanceTicketReviewCard'
import {
  useMaintenanceTicketReview,
  useSaveMaintenanceTicketReview,
} from '../../hooks/use-maintenance-review'
import type { MaintenanceTicketReviewStatus } from '../../types/maintenance-review'
import { maintenanceTicketFixture } from '../fixtures/maintenance-ticket'

const mutateAsync = vi.fn()
const enqueueSnackbar = vi.fn()

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))
vi.mock('../../hooks/use-maintenance-review', () => ({
  useMaintenanceTicketReview: vi.fn(),
  useSaveMaintenanceTicketReview: vi.fn(),
}))

const ticket = maintenanceTicketFixture({
  id: 'ticket-1',
  title: 'Infiltração no banheiro',
  status: 'RESOLVED',
  provider: { id: 'provider-1', name: 'Eletro Rápido' },
})

const openStatus: MaintenanceTicketReviewStatus = {
  criteria: ['QUALITY', 'DEADLINE', 'PRICE'],
  reviewableUntil: '2027-01-12T03:00:00.000Z',
  canReview: true,
  review: null,
}

const review = {
  id: 'review-1',
  source: { type: 'MAINTENANCE_TICKET' as const, id: 'ticket-1' },
  subject: { type: 'MAINTENANCE_PROVIDER' as const, id: 'provider-1' },
  scores: [
    { criterion: 'QUALITY' as const, score: 4 },
    { criterion: 'DEADLINE' as const, score: 5 },
    { criterion: 'PRICE' as const, score: 3 },
  ],
  score: 4,
  comment: 'Chegou no horário.',
  status: 'PUBLISHED' as const,
  editableUntil: '2027-01-09T03:00:00.000Z',
  createdAt: '2027-01-01T15:00:00.000Z',
  updatedAt: '2027-01-01T15:00:00.000Z',
}

function mockStatus(status: MaintenanceTicketReviewStatus | undefined) {
  vi.mocked(useMaintenanceTicketReview).mockReturnValue({ data: status } as ReturnType<
    typeof useMaintenanceTicketReview
  >)
}

function renderCard(status: MaintenanceTicketReviewStatus | undefined) {
  mockStatus(status)
  const view = render(<MaintenanceTicketReviewCard ticket={ticket} />)
  return { ...view, user: setupUser() }
}

function criterionRow(label: string) {
  const row = screen.getByText(label).closest('div')?.parentElement
  if (!row) throw new Error(`row ${label} not found`)
  return within(row)
}

function rate(label: string, stars: string) {
  fireEvent.click(criterionRow(label).getByRole('radio', { name: stars }))
}

function startWith(stars: string) {
  fireEvent.click(screen.getByRole('radio', { name: `Começar a avaliação com ${stars}` }))
}

describe('MaintenanceTicketReviewCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00.000Z'))
    mutateAsync.mockResolvedValue(review)
    vi.mocked(useSaveMaintenanceTicketReview).mockReturnValue({
      mutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useSaveMaintenanceTicketReview>)
  })

  afterEach(() => vi.useRealTimers())

  it('shows nothing while loading or when the person has nothing to rate', () => {
    const { container, rerender } = renderCard(undefined)
    expect(container).toBeEmptyDOMElement()
    mockStatus({ criteria: [], reviewableUntil: null, canReview: false, review: null })
    rerender(<MaintenanceTicketReviewCard ticket={ticket} />)
    expect(container).toBeEmptyDOMElement()
    mockStatus({ ...openStatus, reviewableUntil: null, canReview: false })
    rerender(<MaintenanceTicketReviewCard ticket={ticket} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('invites the rating with the last day to rate and the days left, in the São Paulo calendar', () => {
    const { rerender } = renderCard(openStatus)
    expect(screen.getByText('Como foi o serviço de Eletro Rápido?')).toBeInTheDocument()
    expect(
      screen.getByText('Toque nas estrelas para começar. Você tem até 11/01/2027.'),
    ).toBeInTheDocument()
    expect(screen.getByText('faltam 6 dias')).toBeInTheDocument()
    expect(screen.getAllByRole('radio', { name: /^Começar a avaliação com/ })).toHaveLength(5)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    vi.setSystemTime(new Date('2027-01-12T02:59:00.000Z'))
    rerender(<MaintenanceTicketReviewCard ticket={ticket} />)
    expect(screen.getByText('último dia')).toBeInTheDocument()
  })

  it('asks for every criterion before sending and sends the scores with a trimmed comment', async () => {
    const { user } = renderCard(openStatus)
    startWith('4 estrelas')
    const dialog = screen.getByRole('dialog', { name: /Avaliar Eletro Rápido/ })
    expect(within(dialog).getByText('Chamado "Infiltração no banheiro"')).toBeInTheDocument()
    expect(within(dialog).queryByText('Atendimento')).not.toBeInTheDocument()
    expect(criterionRow('Qualidade').getByRole('radio', { name: '4 estrelas' })).toBeChecked()
    expect(criterionRow('Qualidade').getByText('Muito bom')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Enviar avaliação' }))
    expect(await within(dialog).findAllByText('Dê uma nota de 1 a 5.')).toHaveLength(2)
    expect(mutateAsync).not.toHaveBeenCalled()

    rate('Prazo', '5 estrelas')
    rate('Preço', '1 estrela')
    expect(criterionRow('Prazo').getByText('Excelente')).toBeInTheDocument()
    expect(criterionRow('Preço').getByText('Ruim')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Comentário (opcional)'), '  Ótimo  ')
    expect(within(dialog).getByText('5/1000')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Enviar avaliação' }))

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        mode: 'create',
        payload: {
          scores: [
            { criterion: 'QUALITY', score: 4 },
            { criterion: 'DEADLINE', score: 5 },
            { criterion: 'PRICE', score: 1 },
          ],
          comment: 'Ótimo',
        },
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith('Avaliação enviada.', { variant: 'success' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('counts the comment as the server does and refuses one over 1000 characters', async () => {
    const { user } = renderCard({ ...openStatus, criteria: ['SERVICE'] })
    startWith('5 estrelas')
    const comment = screen.getByLabelText('Comentário (opcional)')
    await user.click(comment)
    await user.paste('😀'.repeat(1001))
    expect(screen.getByText('1001/1000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }))
    expect(await screen.findByText('Use até 1000 caracteres.')).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('shows the server reason by code when the rating is refused', async () => {
    mutateAsync.mockRejectedValue(
      new AxiosError('conflict', '409', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { error: { code: 'REVIEW_WINDOW_CLOSED', message: 'O prazo terminou.' } },
      }),
    )
    const { user } = renderCard({ ...openStatus, criteria: ['SERVICE', 'RESOLUTION'] })
    startWith('5 estrelas')
    rate('Resolução', '4 estrelas')
    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }))
    await waitFor(() =>
      expect(enqueueSnackbar).toHaveBeenCalledWith('O prazo para avaliar este chamado terminou.', {
        variant: 'error',
      }),
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows the sent rating and edits it with the saved values while the edit window is open', async () => {
    const { user } = renderCard({ ...openStatus, canReview: false, review })
    expect(screen.getByText('Você avaliou Eletro Rápido')).toBeInTheDocument()
    expect(screen.getByText('Dá para editar a avaliação até 08/01/2027.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Nota média 4,0' })).toBeInTheDocument()
    expect(screen.getByText('4,0')).toBeInTheDocument()
    expect(screen.getByText('Qualidade 4')).toBeInTheDocument()
    expect(screen.getByText('Prazo 5')).toBeInTheDocument()
    expect(screen.getByText('Preço 3')).toBeInTheDocument()
    expect(screen.getByText('“Chegou no horário.”')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /^Começar/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar avaliação' }))
    expect(criterionRow('Qualidade').getByRole('radio', { name: '4 estrelas' })).toBeChecked()
    expect(screen.getByLabelText('Comentário (opcional)')).toHaveValue('Chegou no horário.')
    expect(screen.getByText('Você pode editar esta avaliação até 08/01/2027.')).toBeInTheDocument()
    rate('Preço', '2 estrelas')
    await user.clear(screen.getByLabelText('Comentário (opcional)'))
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        mode: 'update',
        payload: {
          scores: [
            { criterion: 'QUALITY', score: 4 },
            { criterion: 'DEADLINE', score: 5 },
            { criterion: 'PRICE', score: 2 },
          ],
          comment: null,
        },
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith('Avaliação atualizada.', { variant: 'success' })
  })

  it('locks the edit after the edit window and explains a closed rating window', () => {
    vi.setSystemTime(new Date('2027-01-09T03:00:00.000Z'))
    const { rerender } = renderCard({ ...openStatus, canReview: false, review })
    expect(screen.getByText('O prazo para editar esta avaliação terminou.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar avaliação' })).not.toBeInTheDocument()

    mockStatus({ ...openStatus, canReview: false })
    rerender(<MaintenanceTicketReviewCard ticket={ticket} />)
    expect(screen.getByText('Avaliação de Eletro Rápido')).toBeInTheDocument()
    expect(
      screen.getByText('A avaliação deste serviço não está mais disponível.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
