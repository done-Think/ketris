import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/test/render'
import { setupUser } from '@/test/user-event'

import { PublicReviewComments } from '../../../components/profile/PublicReviewComments'
import { reviewCommentsService } from '../../../services/review-comments-service'
import {
  apiErrorFixture,
  publicReviewCommentFixture,
  publicReviewCommentsPageFixture,
  reviewFixtureNow,
} from '../../fixtures/review-moderation'

const enqueueSnackbar = vi.fn()

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))
vi.mock('../../../services/review-comments-service', () => ({
  reviewCommentsService: { list: vi.fn(), report: vi.fn() },
}))

function renderComments(subjectType: 'AGENCY' | 'BROKER' = 'AGENCY') {
  return renderWithProviders(
    <PublicReviewComments
      profileId="profile-1"
      subjectName="Morada Prime"
      subjectType={subjectType}
    />,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.setSystemTime(reviewFixtureNow)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PublicReviewComments', () => {
  it('stays hidden while the profile has no public comment', async () => {
    vi.mocked(reviewCommentsService.list).mockResolvedValue(publicReviewCommentsPageFixture([]))
    const { container } = renderComments()

    await waitFor(() => expect(reviewCommentsService.list).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the relation and the verified seal instead of the reviewer name', async () => {
    vi.mocked(reviewCommentsService.list).mockResolvedValue(
      publicReviewCommentsPageFixture([
        publicReviewCommentFixture({
          edited: true,
          reply: {
            author: 'AGENCY',
            body: 'Obrigado pela confiança!',
            createdAt: '2026-12-21T15:00:00.000Z',
          },
        }),
        publicReviewCommentFixture({ id: 'review-2', reviewerType: null, score: null }),
      ]),
    )
    renderComments()

    const section = await screen.findByRole('region', { name: 'O que dizem os clientes' })
    expect(within(section).getByText('2 comentários')).toBeVisible()
    const [first, second] = within(section).getAllByRole('listitem')
    expect(first).toHaveTextContent('Inquilino · cliente verificado · há 3 dias · editado')
    expect(within(first).getByRole('img', { name: '5 estrelas' })).toBeVisible()
    expect(within(first).getByText('Resposta de Morada Prime')).toBeVisible()
    expect(within(first).getByText('Obrigado pela confiança!')).toBeVisible()
    expect(second).toHaveTextContent('Cliente · cliente verificado')
    expect(within(second).queryByRole('img')).not.toBeInTheDocument()
    expect(within(section).getByRole('link', { name: 'Regras das avaliações' })).toHaveAttribute(
      'href',
      '/privacy',
    )
  })

  it('names the agency when it answers on the broker profile', async () => {
    vi.mocked(reviewCommentsService.list).mockResolvedValue(
      publicReviewCommentsPageFixture([
        publicReviewCommentFixture({
          reply: {
            author: 'AGENCY',
            body: 'Vamos melhorar.',
            createdAt: '2026-12-21T15:00:00.000Z',
          },
        }),
      ]),
    )
    renderComments('BROKER')

    expect(await screen.findByText('Resposta da imobiliária')).toBeVisible()
  })

  it('loads the next comments on demand', async () => {
    vi.mocked(reviewCommentsService.list)
      .mockResolvedValueOnce(
        publicReviewCommentsPageFixture([publicReviewCommentFixture()], { total: 6 }),
      )
      .mockResolvedValueOnce(
        publicReviewCommentsPageFixture(
          [publicReviewCommentFixture({ id: 'review-6', comment: 'Imóvel bem cuidado.' })],
          { page: 2, total: 6 },
        ),
      )
    const user = setupUser()
    renderComments()

    await user.click(await screen.findByRole('button', { name: 'Ver mais comentários' }))

    expect(await screen.findByText('Imóvel bem cuidado.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Ver mais comentários' })).not.toBeInTheDocument()
  })

  it('reports a comment with a reason and closes the dialog with a confirmation', async () => {
    vi.mocked(reviewCommentsService.list).mockResolvedValue(
      publicReviewCommentsPageFixture([publicReviewCommentFixture()]),
    )
    vi.mocked(reviewCommentsService.report).mockResolvedValue(undefined)
    const user = setupUser()
    renderComments()

    await user.click(
      await screen.findByRole('button', { name: 'Denunciar o comentário de Inquilino' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Denunciar comentário' })
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }))
    expect(await within(dialog).findByText('Escolha um motivo')).toBeVisible()
    expect(reviewCommentsService.report).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('radio', { name: /Tem dado pessoal/ }))
    await user.type(within(dialog).getByRole('textbox'), '  Mostra o telefone do síndico.  ')
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }))

    await waitFor(() =>
      expect(reviewCommentsService.report).toHaveBeenCalledWith('review-1', {
        reason: 'PERSONAL_DATA',
        details: 'Mostra o telefone do síndico.',
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Denúncia enviada. A equipe da Ketris vai analisar.',
      { variant: 'success' },
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it.each([
    [429, 'REVIEW_REPORT_RATE_LIMITED', 'Você enviou muitas denúncias na última hora.'],
    [404, 'REVIEW_NOT_FOUND', 'Este comentário não está mais disponível.'],
  ] as const)('explains a %s refusal by its code', async (status, code, message) => {
    vi.mocked(reviewCommentsService.list).mockResolvedValue(
      publicReviewCommentsPageFixture([publicReviewCommentFixture()]),
    )
    vi.mocked(reviewCommentsService.report).mockRejectedValue(apiErrorFixture(status, code))
    const user = setupUser()
    renderComments()

    await user.click(
      await screen.findByRole('button', { name: 'Denunciar o comentário de Inquilino' }),
    )
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: /Ofensa ou discurso de ódio/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message)
    expect(enqueueSnackbar).not.toHaveBeenCalled()
  })
})
