import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/test/render'
import { setupUser } from '@/test/user-event'

import { ReceivedReviewsPanel } from '../../../components/received-reviews/ReceivedReviewsPanel'
import { receivedReviewsService } from '../../../services/received-reviews-service'
import type { ReceivedReview } from '../../../types/received-reviews'
import {
  apiErrorFixture,
  receivedReviewFixture,
  receivedReviewReplyFixture,
  reviewFixtureNow,
} from '../../fixtures/review-moderation'

const enqueueSnackbar = vi.fn()
const filters = vi.hoisted(() => ({
  filter: 'all' as 'all' | 'unanswered' | 'disputed',
  page: 1,
  setFilter: vi.fn(),
  setPage: vi.fn(),
}))

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))
vi.mock('../../../hooks/use-marketplace-actor-key', () => ({
  useMarketplaceActorKey: () => ['tenant-1', 'user-1', 'OWNER'],
}))
vi.mock('../../../hooks/use-received-reviews-filters', () => ({
  useReceivedReviewsFilters: () => filters,
}))
vi.mock('../../../services/received-reviews-service', () => ({
  receivedReviewsService: { list: vi.fn(), reply: vi.fn(), updateReply: vi.fn(), dispute: vi.fn() },
}))

function mockReviews(items: ReceivedReview[], total = items.length) {
  vi.mocked(receivedReviewsService.list).mockResolvedValue({ items, page: 1, pageSize: 10, total })
}

function renderPanel() {
  return renderWithProviders(
    <ReceivedReviewsPanel subject="agency" pathname="/dashboard/public-profile/agency" />,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.setSystemTime(reviewFixtureNow)
  filters.filter = 'all'
  filters.page = 1
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ReceivedReviewsPanel', () => {
  it('asks the API for the subject, the filter and the page in the URL', async () => {
    filters.filter = 'disputed'
    filters.page = 2
    mockReviews([], 0)
    renderPanel()

    expect(await screen.findByText('Nenhuma avaliação contestada.')).toBeVisible()
    expect(receivedReviewsService.list).toHaveBeenCalledWith({
      subject: 'agency',
      filter: 'disputed',
      page: 2,
      pageSize: 10,
    })
    expect(screen.getByRole('button', { name: /Contestadas/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('changes the filter through the URL state', async () => {
    mockReviews([], 0)
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Sem resposta' }))

    expect(filters.setFilter).toHaveBeenCalledWith('unanswered')
  })

  it('shows the state chips and only the actions the server allows', async () => {
    mockReviews([
      receivedReviewFixture(),
      receivedReviewFixture({
        id: 'review-2',
        comment: 'Comentário antigo.',
        commentPublic: false,
        permissions: { reply: false, editReply: false, dispute: false },
      }),
      receivedReviewFixture({
        id: 'review-3',
        reply: receivedReviewReplyFixture({ moderationStatus: 'PENDING' }),
        dispute: {
          reason: 'FAKE',
          details: 'Essa pessoa nunca foi nossa cliente.',
          createdAt: '2026-12-22T15:00:00.000Z',
          decidedAt: null,
          outcome: null,
        },
        permissions: { reply: false, editReply: true, dispute: false },
      }),
    ])
    renderPanel()

    const [open, old, disputed] = await screen.findAllByRole('listitem')
    expect(open).toHaveTextContent('Inquilino')
    expect(open).toHaveTextContent('há 3 dias')
    expect(within(open).getByText('Publicada')).toBeVisible()
    expect(within(open).getByRole('button', { name: 'Responder' })).toBeVisible()
    expect(within(open).getByRole('button', { name: 'Pedir remoção' })).toBeVisible()

    expect(within(old).getByText('Comentário só para você')).toBeVisible()
    expect(within(old).getByText(/só você vê/)).toBeVisible()
    expect(within(old).queryByRole('button')).not.toBeInTheDocument()

    expect(within(disputed).getByText('Contestação em análise')).toBeVisible()
    expect(within(disputed).getByText('Resposta em análise')).toBeVisible()
    expect(
      within(disputed).getByText(
        'Pedido de remoção: avaliação falsa · Essa pessoa nunca foi nossa cliente.',
      ),
    ).toBeVisible()
    expect(within(disputed).getByText('Sua resposta')).toBeVisible()
    expect(within(disputed).getByRole('button', { name: 'Editar resposta' })).toBeVisible()
    expect(within(disputed).queryByRole('button', { name: 'Responder' })).not.toBeInTheDocument()
  })

  it('tells whose review each line is in the agency editor and follows the row permissions', async () => {
    mockReviews([
      receivedReviewFixture(),
      receivedReviewFixture({
        id: 'review-2',
        subjectType: 'BROKER',
        subjectName: 'Rafael Lima',
        permissions: { reply: false, editReply: false, dispute: true },
      }),
      receivedReviewFixture({
        id: 'review-3',
        subjectType: 'BROKER',
        subjectName: 'Paula Dias',
        reply: receivedReviewReplyFixture({ body: 'Paula saiu, seguimos à disposição.' }),
        permissions: { reply: false, editReply: true, dispute: true },
      }),
      receivedReviewFixture({
        id: 'review-4',
        subjectType: 'BROKER',
        subjectName: 'Ana Costa',
        permissions: { reply: true, editReply: false, dispute: true },
      }),
    ])
    renderPanel()

    const [agency, broker, answered, inactive] = await screen.findAllByRole('listitem')
    expect(within(agency).getByText('Imobiliária')).toBeVisible()
    expect(within(broker).getByText('Corretor(a) Rafael Lima')).toBeVisible()
    expect(within(broker).getByRole('button', { name: 'Pedir remoção' })).toBeVisible()
    expect(within(broker).queryByRole('button', { name: 'Responder' })).not.toBeInTheDocument()
    expect(within(answered).getByText('Resposta pública')).toBeVisible()
    expect(within(answered).queryByText('Sua resposta')).not.toBeInTheDocument()
    expect(within(inactive).getByText('Corretor(a) Ana Costa')).toBeVisible()
    expect(within(inactive).getByRole('button', { name: 'Responder' })).toBeVisible()
  })

  it('does not repeat whose review it is in the broker editor', async () => {
    mockReviews([receivedReviewFixture({ subjectType: 'BROKER', subjectName: 'Rafael Lima' })])
    renderWithProviders(
      <ReceivedReviewsPanel subject="broker" pathname="/dashboard/public-profile" />,
    )

    const [row] = await screen.findAllByRole('listitem')
    expect(within(row).queryByText('Corretor(a) Rafael Lima')).not.toBeInTheDocument()
    expect(within(row).queryByText('Imobiliária')).not.toBeInTheDocument()
  })

  it('stays out of the editor when the account cannot see received reviews', async () => {
    vi.mocked(receivedReviewsService.list).mockRejectedValue(apiErrorFixture(403, 'FORBIDDEN'))
    const { container } = renderPanel()

    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('offers a retry when the list fails', async () => {
    vi.mocked(receivedReviewsService.list).mockRejectedValueOnce(new Error('offline'))
    mockReviews([], 0)
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('Nenhuma avaliação recebida ainda.')).toBeVisible()
  })

  it('publishes a reply, warns about personal data and tells when it waits for review', async () => {
    mockReviews([receivedReviewFixture()])
    vi.mocked(receivedReviewsService.reply).mockResolvedValue(
      receivedReviewReplyFixture({ moderationStatus: 'PENDING' }),
    )
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Responder' }))
    const field = screen.getByRole('textbox', { name: 'Sua resposta pública' })
    expect(field).toHaveFocus()
    expect(screen.getByText(/pode ser editada por 7 dias/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Publicar resposta' }))
    expect(await screen.findByText('Escreva a resposta')).toBeVisible()

    await user.type(field, 'Ligue para 11 98765-4321')
    expect(screen.getByRole('status')).toHaveTextContent(/telefone/)
    await user.click(screen.getByRole('button', { name: 'Publicar resposta' }))

    await waitFor(() =>
      expect(receivedReviewsService.reply).toHaveBeenCalledWith('review-1', {
        body: 'Ligue para 11 98765-4321',
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Resposta enviada. Ela aparece no perfil depois da revisão da Ketris.',
      { variant: 'success' },
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Sua resposta pública' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('edits the reply with its deadline and explains a closed window by code', async () => {
    mockReviews([
      receivedReviewFixture({
        reply: receivedReviewReplyFixture(),
        permissions: { reply: false, editReply: true, dispute: true },
      }),
    ])
    vi.mocked(receivedReviewsService.updateReply).mockRejectedValue(
      apiErrorFixture(409, 'REVIEW_REPLY_EDIT_WINDOW_CLOSED'),
    )
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Editar resposta' }))
    const field = screen.getByRole('textbox', { name: 'Sua resposta pública' })
    expect(field).toHaveValue('Obrigado pelo retorno!')
    expect(screen.getByText(/você pode editar até 27 de dezembro/)).toBeVisible()
    await user.type(field, ' Volte sempre.')
    await user.click(screen.getByRole('button', { name: 'Salvar resposta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O prazo para editar esta resposta terminou.',
    )
    expect(receivedReviewsService.updateReply).toHaveBeenCalledWith('review-1', {
      body: 'Obrigado pelo retorno! Volte sempre.',
    })
  })

  it('asks the moderation to remove a review with a reason and an explanation', async () => {
    mockReviews([receivedReviewFixture()])
    vi.mocked(receivedReviewsService.dispute).mockResolvedValue(null)
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Pedir remoção' }))
    const dialog = screen.getByRole('dialog', { name: 'Pedir remoção da avaliação' })
    expect(within(dialog).getByText('Inquilino · 2 estrelas · há 3 dias')).toBeVisible()
    expect(within(dialog).getByText('“Demoraram para consertar o chuveiro.”')).toBeVisible()
    await user.click(within(dialog).getByRole('radio', { name: /Avaliação falsa/ }))
    await user.type(within(dialog).getByRole('textbox'), 'curto')
    await user.click(within(dialog).getByRole('button', { name: 'Enviar contestação' }))
    expect(await within(dialog).findByText('Use ao menos 20 caracteres.')).toBeVisible()
    expect(receivedReviewsService.dispute).not.toHaveBeenCalled()

    await user.type(within(dialog).getByRole('textbox'), ': nunca alugou conosco.')
    await user.click(within(dialog).getByRole('button', { name: 'Enviar contestação' }))

    await waitFor(() =>
      expect(receivedReviewsService.dispute).toHaveBeenCalledWith('review-1', {
        reason: 'FAKE',
        details: 'curto: nunca alugou conosco.',
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Contestação enviada. Você recebe a decisão no sino e por e-mail.',
      { variant: 'success' },
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('explains a second dispute by its code and keeps the dialog open', async () => {
    mockReviews([receivedReviewFixture()])
    vi.mocked(receivedReviewsService.dispute).mockRejectedValue(
      apiErrorFixture(409, 'REVIEW_DISPUTE_EXISTS'),
    )
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Pedir remoção' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: /Ofensa/ }))
    await user.type(within(dialog).getByRole('textbox'), 'O texto xinga a nossa equipe toda.')
    await user.click(within(dialog).getByRole('button', { name: 'Enviar contestação' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Esta avaliação já foi contestada.',
    )
  })

  it('goes back one page after answering the last unanswered review of the page', async () => {
    filters.filter = 'unanswered'
    filters.page = 2
    mockReviews([receivedReviewFixture()], 11)
    vi.mocked(receivedReviewsService.reply).mockResolvedValue(receivedReviewReplyFixture())
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Responder' }))
    await user.type(screen.getByRole('textbox', { name: 'Sua resposta pública' }), 'Obrigado!')
    await user.click(screen.getByRole('button', { name: 'Publicar resposta' }))

    await waitFor(() => expect(filters.setPage).toHaveBeenCalledWith(1))
  })

  it('keeps the page when the answered review stays in the filter', async () => {
    filters.page = 2
    mockReviews([receivedReviewFixture()], 11)
    vi.mocked(receivedReviewsService.reply).mockResolvedValue(receivedReviewReplyFixture())
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Responder' }))
    await user.type(screen.getByRole('textbox', { name: 'Sua resposta pública' }), 'Obrigado!')
    await user.click(screen.getByRole('button', { name: 'Publicar resposta' }))

    await waitFor(() => expect(enqueueSnackbar).toHaveBeenCalled())
    expect(filters.setPage).not.toHaveBeenCalled()
  })

  it('offers the last page when the page in the URL has no reviews anymore', async () => {
    filters.page = 3
    mockReviews([], 12)
    const user = setupUser()
    renderPanel()

    expect(await screen.findByText('Esta página não tem mais avaliações.')).toBeVisible()
    await user.click(screen.getAllByRole('button', { name: 'Ir para a página 2' })[0])

    expect(filters.setPage).toHaveBeenCalledWith(2)
  })

  it('pages through the reviews with accessible labels', async () => {
    mockReviews([receivedReviewFixture()], 25)
    const user = setupUser()
    renderPanel()

    await user.click(await screen.findByRole('button', { name: 'Ir para a página 2' }))

    expect(filters.setPage).toHaveBeenCalledWith(2)
  })
})
