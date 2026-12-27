import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/test/render'
import { setupUser } from '@/test/user-event'

import { PlatformReviewModerationPage } from '../../../components/PlatformReviewModerationPage'
import { reviewModerationService } from '../../../services/review-moderation-service'
import {
  apiErrorFixture,
  moderationDetailFixture,
  moderationFixtureNow,
  moderationMemberFixture,
  moderationQueueItemFixture,
  moderationQueuePageFixture,
} from '../../fixtures/review-moderation'

const enqueueSnackbar = vi.fn()
const mocks = vi.hoisted(() => ({
  actor: { key: ['admin-1', 'ADMIN'], enabled: true, canModerateReviews: true },
  filters: { tab: 'pending' as 'pending' | 'decided', page: 1, setTab: vi.fn(), setPage: vi.fn() },
  mobile: false,
}))

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))
vi.mock('../../../hooks/use-platform-actor', () => ({ usePlatformActor: () => mocks.actor }))
vi.mock('../../../hooks/use-review-moderation-filters', () => ({
  useReviewModerationFilters: () => mocks.filters,
}))
vi.mock('../../../services/review-moderation-service', () => ({
  reviewModerationService: { list: vi.fn(), summary: vi.fn(), detail: vi.fn(), decide: vi.fn() },
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.setSystemTime(moderationFixtureNow)
  mocks.actor = { key: ['admin-1', 'ADMIN'], enabled: true, canModerateReviews: true }
  mocks.filters.tab = 'pending'
  mocks.filters.page = 1
  mocks.mobile = false
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: mocks.mobile,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
  vi.mocked(reviewModerationService.summary).mockResolvedValue({ pending: 3 })
  vi.mocked(reviewModerationService.list).mockResolvedValue(
    moderationQueuePageFixture([
      moderationQueueItemFixture(),
      moderationQueueItemFixture({
        reviewId: 'review-2',
        subjectType: 'BROKER',
        subjectName: 'Rafael Lima',
        subjects: [{ reviewId: 'review-2', subjectType: 'BROKER', subjectName: 'Rafael Lima' }],
        excerpt: null,
        moderationStatus: 'APPROVED',
        reasons: [
          { kind: 'DISPUTE', reason: 'FAKE' },
          { kind: 'REPORTS', count: 2, reasons: ['OFFENSIVE', 'PERSONAL_DATA'] },
        ],
      }),
    ]),
  )
  vi.mocked(reviewModerationService.detail).mockResolvedValue(moderationDetailFixture())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PlatformReviewModerationPage', () => {
  it('lists the pending queue with why each review is there', async () => {
    renderWithProviders(<PlatformReviewModerationPage />)

    const table = await screen.findByRole('table', { name: 'Fila de moderação de avaliações' })
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toHaveTextContent('Filtro: telefone')
    expect(rows[1]).toHaveTextContent('Liga pra mim 11 98765-4321')
    expect(rows[1]).toHaveTextContent('há 2 horas')
    expect(rows[1]).toHaveTextContent('Segurada')
    expect(rows[2]).toHaveTextContent('Contestação: avaliação falsa')
    expect(rows[2]).toHaveTextContent('Denúncia ×2: ofensa e dado pessoal')
    expect(rows[2]).toHaveTextContent('Morada Prime · corretor(a) Rafael Lima')
    expect(rows[2]).toHaveTextContent('Sem comentário')
    expect(reviewModerationService.list).toHaveBeenCalledWith({
      status: 'pending',
      page: 1,
      pageSize: 10,
    })
    expect(await screen.findByRole('button', { name: /Pendentes/ })).toHaveTextContent('3')
  })

  it('shows both profiles of a visit in a single queue line', async () => {
    vi.mocked(reviewModerationService.list).mockResolvedValue(
      moderationQueuePageFixture([
        moderationQueueItemFixture({
          subjectName: 'Morada Prime · Rafael Lima',
          subjects: [
            { reviewId: 'review-1', subjectType: 'AGENCY', subjectName: 'Morada Prime' },
            { reviewId: 'review-2', subjectType: 'BROKER', subjectName: 'Rafael Lima' },
          ],
        }),
      ]),
    )
    renderWithProviders(<PlatformReviewModerationPage />)

    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent(
      'Morada Prime · corretor(a) Rafael Lima',
    )
    expect(
      screen.getByRole('button', {
        name: 'Analisar a avaliação de Morada Prime · corretor(a) Rafael Lima',
      }),
    ).toBeVisible()
  })

  it('switches tabs through the URL state', async () => {
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(await screen.findByRole('button', { name: 'Decididas' }))

    expect(mocks.filters.setTab).toHaveBeenCalledWith('decided')
  })

  it('shows the queue as cards on a phone', async () => {
    mocks.mobile = true
    renderWithProviders(<PlatformReviewModerationPage />)

    const items = await screen.findAllByRole('listitem')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(items[0]).toHaveTextContent('Morada Prime · há 2 horas')
    expect(
      within(items[0]).getByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    ).toBeVisible()
  })

  it('tells a platform agent that only moderators see the queue', () => {
    mocks.actor = { key: ['agent-1', 'AGENT'], enabled: true, canModerateReviews: false }
    renderWithProviders(<PlatformReviewModerationPage />)

    expect(
      screen.getByText('Só administradores com acesso a dados pessoais moderam avaliações.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Decididas' })).not.toBeInTheDocument()
  })

  it('shows the empty state of the tab', async () => {
    mocks.filters.tab = 'decided'
    vi.mocked(reviewModerationService.list).mockResolvedValue(moderationQueuePageFixture([]))
    renderWithProviders(<PlatformReviewModerationPage />)

    expect(await screen.findByText('Nenhuma decisão registrada ainda.')).toBeVisible()
  })

  it('opens the review, offers only the allowed actions and records the decision', async () => {
    vi.mocked(reviewModerationService.decide).mockResolvedValue({
      decision: null,
      moderationStatus: 'COMMENT_HIDDEN',
    })
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Analisar avaliação' })
    expect(reviewModerationService.detail).toHaveBeenCalledWith('review-1')
    expect(dialog).toHaveTextContent('Morada Prime · corretor(a) Rafael Lima')
    expect(dialog).toHaveTextContent('visitante (Lia Souza, só a moderação vê)')
    expect(dialog).toHaveTextContent('O filtro encontrou: telefone')
    expect(dialog).toHaveTextContent('Notas: Geral 1 e Atendimento 2')
    expect(dialog).toHaveTextContent('Origem: Visita · 20/12/2026 · Apto 12 · situação: realizada')
    expect(
      within(dialog).getByText(/Esta decisão vale para as 2 avaliações desta visita/),
    ).toHaveTextContent('Morada Prime e corretor(a) Rafael Lima')
    expect(within(dialog).getByRole('region', { name: 'corretor(a) Rafael Lima' })).toBeVisible()
    expect(
      within(dialog)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value')),
    ).toEqual(['APPROVE', 'HIDE_COMMENT', 'REMOVE'])

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))
    expect(await within(dialog).findByText('Escolha a decisão')).toBeVisible()

    await user.click(within(dialog).getByRole('radio', { name: /Ocultar só o comentário/ }))
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /Motivo/ }))
    const reasons = within(screen.getByRole('listbox'))
    expect(reasons.queryByRole('option', { name: 'Sem violação' })).not.toBeInTheDocument()
    await user.click(reasons.getByRole('option', { name: 'Dado pessoal de terceiro' }))
    await user.type(within(dialog).getByRole('textbox', { name: /Nota interna/ }), 'Telefone.')
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))

    await waitFor(() =>
      expect(reviewModerationService.decide).toHaveBeenCalledWith('review-1', {
        action: 'HIDE_COMMENT',
        reason: 'PERSONAL_DATA',
        note: 'Telefone.',
      }),
    )
    expect(enqueueSnackbar).toHaveBeenCalledWith('Decisão registrada.', { variant: 'success' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('decides the reply of each profile on its own review', async () => {
    vi.mocked(reviewModerationService.detail).mockResolvedValue(
      moderationDetailFixture({
        allowedActions: ['APPROVE', 'HIDE_COMMENT', 'REMOVE'],
        source: { type: 'CONTRACT', occurredAt: null, label: 'CTR-0010', status: 'CLOSED' },
        group: [
          moderationMemberFixture({
            dispute: {
              reason: 'FAKE',
              details: 'Nunca foi nosso cliente.',
              createdAt: '2026-12-22T15:00:00.000Z',
              decidedAt: null,
              outcome: null,
            },
          }),
          moderationMemberFixture({
            reviewId: 'review-2',
            subjectType: 'BROKER',
            subjectName: 'Rafael Lima',
            reply: {
              body: 'Me liga no 11 98765-4321',
              contentFlags: ['PHONE'],
              moderationStatus: 'PENDING',
              updatedAt: '2026-12-23T14:00:00.000Z',
            },
            reports: [{ reason: 'OFFENSIVE', count: 2, details: ['Muito agressivo.'] }],
            pendingReports: 2,
            allowedActions: ['APPROVE_REPLY', 'REMOVE_REPLY'],
          }),
        ],
      }),
    )
    vi.mocked(reviewModerationService.decide).mockResolvedValue({
      decision: null,
      moderationStatus: 'APPROVED',
    })
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(dialog).toHaveTextContent('Origem: Contrato · CTR-0010 · situação: encerrado'),
    )
    const agency = within(dialog).getByRole('region', { name: 'Morada Prime' })
    expect(agency).toHaveTextContent(
      'Contestação do avaliado: avaliação falsa · “Nunca foi nosso cliente.”',
    )
    const broker = within(dialog).getByRole('region', { name: 'corretor(a) Rafael Lima' })
    expect(broker).toHaveTextContent(
      'Resposta do avaliado (segurada): “Me liga no 11 98765-4321” · o filtro encontrou telefone',
    )
    expect(broker).toHaveTextContent('Denúncias (2 sem decisão): ofensa ×2 · “Muito agressivo.”')

    await user.click(
      within(dialog).getByRole('radio', {
        name: /Remover a resposta de corretor\(a\) Rafael Lima/,
      }),
    )
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /Motivo/ }))
    await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Ofensa' }))
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))

    await waitFor(() =>
      expect(reviewModerationService.decide).toHaveBeenCalledWith('review-2', {
        action: 'REMOVE_REPLY',
        reason: 'OFFENSIVE',
        note: null,
      }),
    )
  })

  it('shows the calendar day a contract started, without shifting it to the day before', async () => {
    vi.mocked(reviewModerationService.detail).mockResolvedValue(
      moderationDetailFixture({
        source: {
          type: 'CONTRACT',
          occurredAt: '2026-03-01T00:00:00.000Z',
          label: 'CTR-0010',
          status: 'ACTIVE',
        },
      }),
    )
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )

    const dialog = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(dialog).toHaveTextContent('Origem: Contrato · 01/03/2026 · CTR-0010'),
    )
  })

  it('shows the day of a visit in the São Paulo time zone', async () => {
    vi.mocked(reviewModerationService.detail).mockResolvedValue(
      moderationDetailFixture({
        source: {
          type: 'VISIT',
          occurredAt: '2026-03-01T01:30:00.000Z',
          label: 'Apto 12',
          status: 'COMPLETED',
        },
      }),
    )
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )

    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog).toHaveTextContent('Origem: Visita · 28/02/2026 · Apto 12'))
  })

  it('fills the only possible reason when publishing the comment', async () => {
    vi.mocked(reviewModerationService.decide).mockResolvedValue({
      decision: null,
      moderationStatus: 'APPROVED',
    })
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('radio', { name: /Publicar/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))

    await waitFor(() =>
      expect(reviewModerationService.decide).toHaveBeenCalledWith('review-1', {
        action: 'APPROVE',
        reason: 'NO_VIOLATION',
        note: null,
      }),
    )
  })

  it('goes back to the last page when the decided review left the queue and emptied the page', async () => {
    mocks.filters.page = 2
    vi.mocked(reviewModerationService.list)
      .mockResolvedValueOnce(
        moderationQueuePageFixture([moderationQueueItemFixture()], { page: 2, total: 11 }),
      )
      .mockResolvedValue(moderationQueuePageFixture([], { page: 2, total: 10 }))
    vi.mocked(reviewModerationService.decide).mockResolvedValue({
      decision: null,
      moderationStatus: 'APPROVED',
    })
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('radio', { name: /Publicar/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))

    await waitFor(() => expect(mocks.filters.setPage).toHaveBeenCalledWith(1))
  })

  it('stays on the page when the decided review is still in the queue', async () => {
    mocks.filters.page = 2
    vi.mocked(reviewModerationService.list).mockResolvedValue(
      moderationQueuePageFixture([moderationQueueItemFixture()], { page: 2, total: 11 }),
    )
    vi.mocked(reviewModerationService.decide).mockResolvedValue({
      decision: null,
      moderationStatus: 'APPROVED',
    })
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('radio', { name: /Publicar/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(reviewModerationService.list).toHaveBeenCalledTimes(3))
    await act(async () => {
      await vi.mocked(reviewModerationService.list).mock.results[2]?.value
    })
    expect(mocks.filters.setPage).not.toHaveBeenCalled()
  })

  it('offers the last page when the page in the URL has no reviews anymore', async () => {
    mocks.filters.page = 3
    vi.mocked(reviewModerationService.list).mockResolvedValue(
      moderationQueuePageFixture([], { page: 3, total: 12 }),
    )
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    expect(await screen.findByText('Esta página não tem mais avaliações.')).toBeVisible()
    await user.click(screen.getAllByRole('button', { name: 'Ir para a página 2' })[0])

    expect(mocks.filters.setPage).toHaveBeenCalledWith(2)
  })

  it('explains by code when another moderator decided first', async () => {
    vi.mocked(reviewModerationService.decide).mockRejectedValue(
      apiErrorFixture(409, 'REVIEW_MODERATION_CONFLICT'),
    )
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('radio', { name: /Publicar/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar decisão' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Outra pessoa da moderação decidiu esta avaliação antes. A fila foi atualizada.',
    )
    await waitFor(() => expect(reviewModerationService.list).toHaveBeenCalledTimes(2))
  })

  it('shows a decided review read-only when nothing is left to decide', async () => {
    vi.mocked(reviewModerationService.detail).mockResolvedValue(
      moderationDetailFixture({
        allowedActions: [],
        moderationStatus: 'COMMENT_HIDDEN',
        group: [
          moderationMemberFixture({
            moderationStatus: 'COMMENT_HIDDEN',
            decisions: [
              {
                id: 'decision-1',
                action: 'HIDE_COMMENT',
                reason: 'PERSONAL_DATA',
                note: 'Telefone.',
                moderatorName: 'Ana',
                previousStatus: 'PENDING',
                createdAt: '2026-12-23T14:00:00.000Z',
              },
            ],
          }),
        ],
      }),
    )
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByText('Não há nada para decidir nesta avaliação agora.'),
    ).toBeVisible()
    expect(dialog).toHaveTextContent('Ana: Ocultar só o comentário (Dado pessoal de terceiro)')
    expect(dialog).toHaveTextContent('nota: Telefone.')
    expect(
      within(dialog).queryByRole('button', { name: 'Confirmar decisão' }),
    ).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('explains a review that no longer exists', async () => {
    vi.mocked(reviewModerationService.detail).mockRejectedValue(
      apiErrorFixture(404, 'REVIEW_NOT_FOUND'),
    )
    const user = setupUser()
    renderWithProviders(<PlatformReviewModerationPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Analisar a avaliação de Morada Prime' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Esta avaliação não existe mais.')
  })
})
