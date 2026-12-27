import { describe, expect, it } from 'vitest'

import { GetSourceReviewUseCase } from '../../../application/use-cases/get-source-review.use-case'
import { ReviewSourceNotFoundError } from '../../../domain/errors'
import type { SourceReviewInput } from '../../../types/review-application'
import {
  agencyOwner,
  completedAt,
  createReviewRepository,
  createTicketSource,
  now,
  participation,
  renter,
  storedReview,
} from '../../fixtures/review'

const input: SourceReviewInput = {
  actor: agencyOwner,
  source: { type: 'MAINTENANCE_TICKET', id: 'ticket-1' },
}
const deadline = new Date('2027-01-01T03:00:00.000Z')

function setup({
  source = createTicketSource(),
  repository = createReviewRepository(),
  at = now,
} = {}) {
  const useCase = new GetSourceReviewUseCase(repository, [source], () => at)
  return { useCase, repository, source }
}

describe('GetSourceReviewUseCase', () => {
  it('libera a avaliação de quem participou e ainda não avaliou, com o prazo pronto', async () => {
    const { useCase, repository, source } = setup()

    await expect(useCase.execute(input)).resolves.toEqual({
      criteria: ['QUALITY', 'DEADLINE', 'PRICE'],
      reviewableUntil: deadline,
      canReview: true,
      review: null,
    })
    expect(source.findParticipation).toHaveBeenCalledWith('ticket-1', agencyOwner)
    expect(repository.findAuthoredBySource).toHaveBeenCalledWith({
      source: input.source,
      subjectType: 'MAINTENANCE_PROVIDER',
      authorUserId: 'owner-1',
      tenantId: 'tenant-1',
      contractPeriod: null,
    })
  })

  it('procura a avaliação do inquilino sem prender ao tenant dele', async () => {
    const { useCase, repository } = setup({
      source: createTicketSource(participation({ criteria: ['SERVICE', 'RESOLUTION'] })),
    })

    await useCase.execute({ ...input, actor: renter })

    expect(repository.findAuthoredBySource).toHaveBeenCalledWith(
      expect.objectContaining({ authorUserId: 'renter-1', tenantId: null }),
    )
  })

  it('devolve a avaliação já feita, com o prazo de edição, e não libera outra', async () => {
    const record = storedReview({ status: 'HIDDEN', comment: 'Chegou atrasado.' })
    const { useCase } = setup({
      repository: createReviewRepository({
        findAuthoredBySource: async () => ({ record, removed: false }),
      }),
    })

    const view = await useCase.execute(input)

    expect(view.canReview).toBe(false)
    expect(view.review).toMatchObject({
      id: 'review-1',
      status: 'HIDDEN',
      score: 4,
      comment: 'Chegou atrasado.',
      editableUntil: new Date('2026-12-16T03:00:00.000Z'),
      canEdit: true,
    })
  })

  it('says the review can no longer be edited after the window, the moderation or a dispute', async () => {
    const viewOf = async (record: ReturnType<typeof storedReview>, at = now) =>
      (
        await setup({
          at,
          repository: createReviewRepository({
            findAuthoredBySource: async () => ({ record, removed: false }),
          }),
        }).useCase.execute(input)
      ).review

    await expect(
      viewOf(storedReview(), new Date('2026-12-16T02:59:59.999Z')),
    ).resolves.toMatchObject({ canEdit: true })
    await expect(
      viewOf(storedReview(), new Date('2026-12-16T03:00:00.000Z')),
    ).resolves.toMatchObject({ canEdit: false })
    await expect(viewOf(storedReview({ moderatedAt: now }))).resolves.toMatchObject({
      canEdit: false,
    })
    await expect(viewOf(storedReview({ openDispute: true }))).resolves.toMatchObject({
      canEdit: false,
    })
  })

  it('não mostra nem libera de novo a avaliação removida pela moderação', async () => {
    const { useCase } = setup({
      repository: createReviewRepository({
        findAuthoredBySource: async () => ({ record: storedReview(), removed: true }),
      }),
    })

    await expect(useCase.execute(input)).resolves.toMatchObject({
      canReview: false,
      review: null,
    })
  })

  it.each([
    ['no último instante do 30º dia', new Date('2027-01-01T02:59:59.999Z'), true],
    ['no começo do 31º dia', deadline, false],
    ['antes da conclusão', new Date(completedAt.getTime() - 1), false],
  ])('%s a avaliação fica liberada = %s', async (_moment, at, canReview) => {
    const { useCase } = setup({ at })

    await expect(useCase.execute(input)).resolves.toMatchObject({
      canReview,
      reviewableUntil: deadline,
    })
  })

  it('não libera nem dá prazo enquanto o atendimento não está concluído', async () => {
    const { useCase } = setup({
      source: createTicketSource(participation({ completedAt: null })),
    })

    await expect(useCase.execute(input)).resolves.toEqual({
      criteria: ['QUALITY', 'DEADLINE', 'PRICE'],
      reviewableUntil: null,
      canReview: false,
      review: null,
    })
  })

  it.each([
    ['sem avaliado definido', participation({ subject: null })],
    ['para quem não tem critério para avaliar', participation({ criteria: [] })],
  ])('não oferece avaliação %s', async (_case, result) => {
    const { useCase, repository } = setup({ source: createTicketSource(result) })

    await expect(useCase.execute(input)).resolves.toEqual({
      criteria: [],
      reviewableUntil: null,
      canReview: false,
      review: null,
    })
    expect(repository.findAuthoredBySource).not.toHaveBeenCalled()
  })

  it('responde 404 quando quem pede não participou do atendimento', async () => {
    const { useCase, repository } = setup({ source: createTicketSource(null) })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewSourceNotFoundError)
    expect(repository.findAuthoredBySource).not.toHaveBeenCalled()
  })

  it('responde 404 para origem sem fonte registrada', async () => {
    const { useCase } = setup()

    await expect(
      useCase.execute({ ...input, source: { type: 'VISIT', id: 'visit-1' } }),
    ).rejects.toBeInstanceOf(ReviewSourceNotFoundError)
  })
})
