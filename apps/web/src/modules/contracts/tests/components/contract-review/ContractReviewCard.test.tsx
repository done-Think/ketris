import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ContractReviewCard } from '../../../components/contract-review/ContractReviewCard'
import { useContractReview, useSaveContractReview } from '../../../hooks/use-contract-review'
import type { ContractReview, ContractReviewStatus } from '../../../types/contract-review'

const mutateAsync = vi.fn()
const enqueueSnackbar = vi.fn()

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))
vi.mock('../../../hooks/use-contract-review', () => ({
  useContractReview: vi.fn(),
  useSaveContractReview: vi.fn(),
}))

const target = {
  contractId: 'contract-1',
  contractCode: 'CTR-2026-0010',
  agencyName: 'Morada Prime',
}

const openStatus: ContractReviewStatus = {
  criteria: ['OVERALL'],
  optionalCriteria: ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'],
  reviewableUntil: '2027-01-01T03:00:00.000Z',
  canReview: true,
  period: { key: 'S1', moment: 'PERIODIC' },
  reviewerType: 'RENTER',
  review: null,
}

const review: ContractReview = {
  id: 'review-1',
  subject: { type: 'AGENCY', id: 'agency' },
  source: { type: 'CONTRACT', id: 'contract-1' },
  status: 'PUBLISHED',
  score: 4,
  scores: [
    { criterion: 'OVERALL', score: 4 },
    { criterion: 'SERVICE', score: 5 },
  ],
  comment: 'Atendimento rápido.',
  commentPublic: true,
  moderationStatus: 'APPROVED',
  canEdit: true,
  createdAt: '2026-12-20T15:00:00.000Z',
  updatedAt: '2026-12-20T15:00:00.000Z',
  editableUntil: '2026-12-28T03:00:00.000Z',
}

function mockStatus(status: ContractReviewStatus | undefined) {
  vi.mocked(useContractReview).mockReturnValue({ data: status } as ReturnType<
    typeof useContractReview
  >)
}

function renderCard(status: ContractReviewStatus | undefined) {
  mockStatus(status)
  const view = render(<ContractReviewCard target={target} />)
  return { ...view, user: setupUser() }
}

function criterionRow(label: string) {
  const row = screen.getByText(label).closest('div')?.parentElement
  if (!row) throw new Error(`row ${label} not found`)
  return within(row)
}

describe('ContractReviewCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'))
    mutateAsync.mockResolvedValue(review)
    vi.mocked(useSaveContractReview).mockReturnValue({
      mutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useSaveContractReview>)
  })

  afterEach(() => vi.useRealTimers())

  it('shows nothing while loading, without an open period or after a semester window', () => {
    const { container, rerender } = renderCard(undefined)
    expect(container).toBeEmptyDOMElement()
    mockStatus({ ...openStatus, criteria: [], canReview: false, reviewableUntil: null })
    rerender(<ContractReviewCard target={target} />)
    expect(container).toBeEmptyDOMElement()
    mockStatus({ ...openStatus, canReview: false })
    rerender(<ContractReviewCard target={target} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('invites the semester rating with the last day and the days left', () => {
    renderCard(openStatus)
    expect(screen.getByText('Como está sendo a Morada Prime?')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Seu contrato fez mais 6 meses. Dê uma nota para a administração do seu aluguel até 31/12/2026.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('faltam 9 dias')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Avaliar imobiliária' })).toBeInTheDocument()
  })

  it('invites the closing rating with its own text', () => {
    renderCard({ ...openStatus, period: { key: 'END', moment: 'CLOSING' } })
    expect(
      screen.getByText(
        'Seu contrato foi encerrado. Conte como foi a administração do aluguel até 31/12/2026.',
      ),
    ).toBeInTheDocument()
  })

  it('asks only for the overall rating and sends the optional ones that were given', async () => {
    const { user } = renderCard(openStatus)
    await user.click(screen.getByRole('button', { name: 'Avaliar imobiliária' }))
    const dialog = screen.getByRole('dialog', { name: /Avaliar a Morada Prime/ })
    expect(within(dialog).getByText('Contrato #0010 · avaliação dos 6 meses')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Enviar avaliação' }))
    expect(await within(dialog).findAllByText('Dê uma nota de 1 a 5.')).toHaveLength(1)
    expect(mutateAsync).not.toHaveBeenCalled()
    expect(within(dialog).getByText('Nota geral').parentElement).toHaveFocus()

    fireEvent.click(within(dialog).getAllByRole('radio', { name: '4 estrelas' })[0])
    expect(within(dialog).getByText('Muito boa')).toBeInTheDocument()
    fireEvent.click(criterionRow('Atendimento').getByRole('radio', { name: '5 estrelas' }))
    fireEvent.click(
      criterionRow('Agilidade na manutenção').getByRole('radio', { name: '2 estrelas' }),
    )
    await user.click(criterionRow('Agilidade na manutenção').getByRole('button', { name: 'Pular' }))
    expect(criterionRow('Agilidade na manutenção').getByText('Pulado')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Comentário (opcional)'), '  Bom  ')
    await user.click(within(dialog).getByRole('button', { name: 'Enviar avaliação' }))

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        mode: 'create',
        payload: {
          scores: [
            { criterion: 'OVERALL', score: 4 },
            { criterion: 'SERVICE', score: 5 },
          ],
          comment: 'Bom',
        },
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith('Avaliação enviada.', { variant: 'success' })
  })

  it('starts the overall rating from the stars of the invite', () => {
    renderCard(openStatus)
    fireEvent.click(screen.getByRole('radio', { name: 'Começar a avaliação com 3 estrelas' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getAllByRole('radio', { name: '3 estrelas' })[0]).toBeChecked()
  })

  it('shows the server reason by code when the rating is refused', async () => {
    mutateAsync.mockRejectedValue(
      new AxiosError('conflict', '409', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { error: { code: 'REVIEW_ALREADY_EXISTS', message: 'Já avaliou.' } },
      }),
    )
    const { user } = renderCard(openStatus)
    fireEvent.click(screen.getByRole('radio', { name: 'Começar a avaliação com 5 estrelas' }))
    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }))
    await waitFor(() =>
      expect(enqueueSnackbar).toHaveBeenCalledWith('Você já avaliou este período.', {
        variant: 'error',
      }),
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows the sent rating and edits it with the saved values', async () => {
    const { user } = renderCard({ ...openStatus, canReview: false, review })
    expect(screen.getByText('Você avaliou a Morada Prime neste semestre')).toBeInTheDocument()
    expect(screen.getByText('Dá para editar a avaliação até 27/12/2026.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Nota geral 4,0' })).toBeInTheDocument()
    expect(screen.getByText('Nota geral 4')).toBeInTheDocument()
    expect(screen.getByText('Atendimento 5')).toBeInTheDocument()
    expect(screen.getByText('“Atendimento rápido.”')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar avaliação' }))
    const dialog = screen.getByRole('dialog')
    expect(criterionRow('Atendimento').getByRole('radio', { name: '5 estrelas' })).toBeChecked()
    expect(within(dialog).getByLabelText('Comentário (opcional)')).toHaveValue(
      'Atendimento rápido.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ mode: 'update' })),
    )
  })

  it('tells the renter that the comment goes public and warns about personal data', async () => {
    const { user } = renderCard(openStatus)
    await user.click(screen.getByRole('button', { name: 'Avaliar imobiliária' }))
    const dialog = screen.getByRole('dialog')

    expect(
      within(dialog).getByText(
        'Seu comentário aparece no perfil público da imobiliária, sem o seu nome.',
      ),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'regras das avaliações' })).toHaveAttribute(
      'href',
      '/privacy',
    )
    expect(within(dialog).queryByRole('status')).not.toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Comentário (opcional)'), 'CPF 529.982.247-25')
    expect(within(dialog).getByRole('status')).toHaveTextContent('Seu comentário tem um CPF.')
  })

  it('keeps the private promise of an old comment and shows a review under moderation', async () => {
    const { user } = renderCard({
      ...openStatus,
      canReview: false,
      review: { ...review, commentPublic: false, moderationStatus: 'PENDING' },
    })
    expect(screen.getByText(/está em análise pela equipe da Ketris/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar avaliação' }))
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByText(
        'Seu comentário vai só para a imobiliária. No perfil público aparece só a nota.',
      ),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/está em análise pela equipe da Ketris/)).toBeInTheDocument()
  })

  it('explains by code that a moderated rating cannot change anymore', async () => {
    mutateAsync.mockRejectedValue(
      new AxiosError('conflict', '409', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { error: { code: 'REVIEW_LOCKED_BY_MODERATION', message: 'Travada.' } },
      }),
    )
    const { user } = renderCard({ ...openStatus, canReview: false, review })
    await user.click(screen.getByRole('button', { name: 'Editar avaliação' }))
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() =>
      expect(enqueueSnackbar).toHaveBeenCalledWith(
        'Esta avaliação passou pela moderação da Ketris e não pode mais ser editada.',
        { variant: 'error' },
      ),
    )
  })

  it('explains a rating locked by the moderation and hides the edit button', () => {
    renderCard({ ...openStatus, canReview: false, review: { ...review, canEdit: false } })

    expect(
      screen.getByText(
        'Sua avaliação está em análise pela equipe da Ketris e não pode ser editada agora.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Dá para editar a avaliação até/)).not.toBeInTheDocument()
    expect(
      screen.queryByText('O prazo para editar esta avaliação terminou.'),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar avaliação' })).not.toBeInTheDocument()
  })

  it('tells the renter that the moderation hid the comment', () => {
    renderCard({
      ...openStatus,
      canReview: false,
      review: { ...review, moderationStatus: 'COMMENT_HIDDEN', canEdit: false },
    })

    expect(
      screen.getByText('A moderação da Ketris ocultou o seu comentário. A nota continua valendo.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar avaliação' })).not.toBeInTheDocument()
  })

  it('locks the edit after 7 days and explains the closed final rating', () => {
    vi.setSystemTime(new Date('2026-12-29T12:00:00.000Z'))
    const { rerender } = renderCard({ ...openStatus, canReview: false, review })
    expect(screen.getByText('O prazo para editar esta avaliação terminou.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar avaliação' })).not.toBeInTheDocument()

    mockStatus({ ...openStatus, canReview: false, period: { key: 'END', moment: 'CLOSING' } })
    rerender(<ContractReviewCard target={target} />)
    expect(screen.getByText('Avaliação da Morada Prime')).toBeInTheDocument()
    expect(
      screen.getByText('O prazo para avaliar o encerramento deste contrato terminou.'),
    ).toBeInTheDocument()
  })
})
