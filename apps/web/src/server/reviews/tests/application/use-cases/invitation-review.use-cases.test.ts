import { describe, expect, it, vi } from 'vitest'

import { CancelVisitReviewInvitationUseCase } from '../../../application/use-cases/cancel-visit-review-invitation.use-case'
import { GetInvitationReviewUseCase } from '../../../application/use-cases/get-invitation-review.use-case'
import { GetVisitReviewInvitationUseCase } from '../../../application/use-cases/get-visit-review-invitation.use-case'
import { SubmitInvitationReviewUseCase } from '../../../application/use-cases/submit-invitation-review.use-case'
import { UpdateInvitationReviewUseCase } from '../../../application/use-cases/update-invitation-review.use-case'
import {
  ReviewAlreadyExistsError,
  ReviewCriteriaMismatchError,
  ReviewEditWindowClosedError,
  ReviewInvitationNotFoundError,
  ReviewLockedByModerationError,
  ReviewRateLimitedError,
  ReviewWindowClosedError,
} from '../../../domain/errors'
import type { InvitationReviewInput } from '../../../types/review-invitation'
import type { ReviewModerationChange } from '../../../types/review-moderation'
import { createLimiter, createModerationNotifier } from '../../fixtures/review'
import {
  createInvitationRepository,
  createInvitationTokens,
  invitationToken,
  invitationReview,
  issuedAt,
  reviewedInvitation,
  storedInvitation,
} from '../../fixtures/review-invitation'

const noticedAt = new Date('2026-12-11T12:00:00.000Z')
const approved: ReviewModerationChange = {
  contentFlags: [],
  moderationStatus: 'APPROVED',
  receivedNoticeAt: noticedAt,
}

const input: InvitationReviewInput = {
  token: invitationToken,
  broker: [{ criterion: 'SERVICE', score: 5 }],
  agency: [{ criterion: 'SERVICE', score: 3 }],
  comment: '  Corretor pontual.  ',
}

describe('GetInvitationReviewUseCase', () => {
  it('procura o convite pelo hash do link e mostra o formulário aberto', async () => {
    const repository = createInvitationRepository()
    const tokens = createInvitationTokens()
    const useCase = new GetInvitationReviewUseCase(repository, tokens, () => issuedAt)

    const view = await useCase.execute(invitationToken)

    expect(repository.findByTokenHash).toHaveBeenCalledWith(`hash:${invitationToken}`)
    expect(view).toMatchObject({
      state: 'OPEN',
      recipientName: 'Lia Souza',
      criteria: { broker: ['SERVICE'], agency: ['SERVICE'] },
      broker: { name: 'Rafael Lima', reviewScores: null },
      agency: { name: 'Morada Prime', reviewScores: null },
      comment: null,
      canEdit: false,
      editableUntil: null,
    })
  })

  it('responde 404 para link que não existe', async () => {
    const repository = createInvitationRepository({
      findByTokenHash: vi.fn().mockResolvedValue(null),
    })
    const useCase = new GetInvitationReviewUseCase(repository, createInvitationTokens())

    await expect(useCase.execute(invitationToken)).rejects.toBeInstanceOf(
      ReviewInvitationNotFoundError,
    )
  })

  it('mostra as notas dadas e o prazo de edição depois de avaliar', async () => {
    const repository = createInvitationRepository({
      findByTokenHash: vi.fn().mockResolvedValue(reviewedInvitation()),
    })
    const useCase = new GetInvitationReviewUseCase(
      repository,
      createInvitationTokens(),
      () => new Date('2026-12-12T12:00:00.000Z'),
    )

    await expect(useCase.execute(invitationToken)).resolves.toMatchObject({
      state: 'REVIEWED',
      canEdit: true,
      editableUntil: new Date('2026-12-19T03:00:00.000Z'),
      broker: { reviewScores: [{ criterion: 'SERVICE', score: 5 }] },
      agency: { reviewScores: [{ criterion: 'SERVICE', score: 4 }] },
      comment: 'Atendimento atencioso.',
    })
  })

  it('esconde as notas quando o convite foi cancelado', async () => {
    const repository = createInvitationRepository({
      findByTokenHash: vi.fn().mockResolvedValue(reviewedInvitation({ canceledAt: issuedAt })),
    })
    const useCase = new GetInvitationReviewUseCase(repository, createInvitationTokens())

    await expect(useCase.execute(invitationToken)).resolves.toMatchObject({
      state: 'CLOSED',
      broker: { reviewScores: null },
      agency: { reviewScores: null },
      comment: null,
    })
  })

  it('says the comment is public and blocks the edit once the moderation decided', async () => {
    const decided = reviewedInvitation({
      reviews: [
        invitationReview('BROKER', { moderationStatus: 'COMMENT_HIDDEN', moderatedAt: issuedAt }),
        invitationReview('AGENCY', { moderationStatus: 'COMMENT_HIDDEN', moderatedAt: issuedAt }),
      ],
    })
    const repository = createInvitationRepository({
      findByTokenHash: vi.fn().mockResolvedValue(decided),
    })
    const useCase = new GetInvitationReviewUseCase(
      repository,
      createInvitationTokens(),
      () => new Date('2026-12-12T12:00:00.000Z'),
    )

    await expect(useCase.execute(invitationToken)).resolves.toMatchObject({
      commentPublic: true,
      moderationStatus: 'COMMENT_HIDDEN',
      canEdit: false,
    })
  })

  it('blocks the edit while a dispute is open on one of the reviews', async () => {
    const disputed = reviewedInvitation({
      reviews: [invitationReview('BROKER'), invitationReview('AGENCY', { openDispute: true })],
    })
    const useCase = new GetInvitationReviewUseCase(
      createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(disputed) }),
      createInvitationTokens(),
      () => new Date('2026-12-12T12:00:00.000Z'),
    )

    await expect(useCase.execute(invitationToken)).resolves.toMatchObject({
      state: 'REVIEWED',
      canEdit: false,
    })
  })

  it('reports a held review while it waits for the moderation', async () => {
    const held = reviewedInvitation({
      reviews: [
        invitationReview('BROKER', { moderationStatus: 'PENDING' }),
        invitationReview('AGENCY', { moderationStatus: 'PENDING' }),
      ],
    })
    const useCase = new GetInvitationReviewUseCase(
      createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(held) }),
      createInvitationTokens(),
      () => new Date('2026-12-12T12:00:00.000Z'),
    )

    await expect(useCase.execute(invitationToken)).resolves.toMatchObject({
      moderationStatus: 'PENDING',
      canEdit: true,
    })
  })
})

describe('SubmitInvitationReviewUseCase', () => {
  function setup({
    repository = createInvitationRepository(),
    allowed = true,
    at = issuedAt,
    notifier = createModerationNotifier(),
  } = {}) {
    const limiter = createLimiter(allowed)
    const useCase = new SubmitInvitationReviewUseCase(
      repository,
      createInvitationTokens(),
      limiter,
      notifier,
      () => at,
    )
    return { useCase, repository, limiter, notifier }
  }

  it('grava a nota do corretor e a da imobiliária com o mesmo comentário', async () => {
    const { useCase, repository, limiter } = setup()

    const view = await useCase.execute(input)

    expect(limiter.consume).toHaveBeenCalledWith('invitation:invitation-1')
    expect(repository.createReviews).toHaveBeenCalledWith({
      invitation: storedInvitation(),
      comment: 'Corretor pontual.',
      moderation: {
        commentVisibility: 'PUBLIC',
        contentFlags: [],
        moderationStatus: 'APPROVED',
        receivedNoticeAt: issuedAt,
      },
      reviews: [
        { subjectType: 'BROKER', subjectId: 'broker-1', scores: input.broker },
        { subjectType: 'AGENCY', subjectId: 'tenant-1', scores: input.agency },
      ],
    })
    expect(view).toMatchObject({ state: 'REVIEWED', canEdit: true, comment: 'Corretor pontual.' })
  })

  it('warns the broker and the agency when the comment is clean', async () => {
    const { useCase, notifier } = setup()

    await useCase.execute(input)

    expect(notifier.reviewReceived).toHaveBeenCalledTimes(2)
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-broker', score: 5 })
    expect(notifier.reviewReceived).toHaveBeenCalledWith({ reviewId: 'review-agency', score: 3 })
  })

  it('holds both reviews when the comment has a link and warns nobody', async () => {
    const { useCase, repository, notifier } = setup()

    const view = await useCase.execute({ ...input, comment: 'Veja www.golpe.com' })

    expect(repository.createReviews).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: {
          commentVisibility: 'PUBLIC',
          contentFlags: ['LINK'],
          moderationStatus: 'PENDING',
          receivedNoticeAt: null,
        },
      }),
    )
    expect(view).toMatchObject({ moderationStatus: 'PENDING', commentPublic: true })
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('recusa quem já avaliou por esse link', async () => {
    const { useCase, repository } = setup({
      repository: createInvitationRepository({
        findByTokenHash: vi.fn().mockResolvedValue(reviewedInvitation()),
      }),
    })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewAlreadyExistsError)
    expect(repository.createReviews).not.toHaveBeenCalled()
  })

  it('recusa depois do prazo do convite', async () => {
    const { useCase } = setup({ at: storedInvitation().expiresAt })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewWindowClosedError)
  })

  it('recusa critério diferente do atendimento', async () => {
    const { useCase } = setup()

    await expect(
      useCase.execute({ ...input, broker: [{ criterion: 'QUALITY', score: 5 }] }),
    ).rejects.toBeInstanceOf(ReviewCriteriaMismatchError)
  })

  it('recusa quando passou do limite de tentativas', async () => {
    const { useCase, repository } = setup({ allowed: false })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewRateLimitedError)
    expect(repository.createReviews).not.toHaveBeenCalled()
  })

  it('responde 404 para link que não existe, sem gastar tentativa', async () => {
    const { useCase, limiter } = setup({
      repository: createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(null) }),
    })

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewInvitationNotFoundError)
    expect(limiter.consume).not.toHaveBeenCalled()
  })
})

describe('UpdateInvitationReviewUseCase', () => {
  function setup(
    at: Date,
    repository = createInvitationRepository({
      findByTokenHash: vi.fn().mockResolvedValue(reviewedInvitation()),
    }),
    notifier = createModerationNotifier(),
  ) {
    const useCase = new UpdateInvitationReviewUseCase(
      repository,
      createInvitationTokens(),
      createLimiter(),
      notifier,
      () => at,
    )
    return { useCase, repository, notifier }
  }

  it('troca as duas notas e o comentário dentro de 7 dias', async () => {
    const { useCase, repository } = setup(new Date('2026-12-19T02:59:59.999Z'))

    const view = await useCase.execute({ ...input, comment: null })

    expect(repository.updateReviews).toHaveBeenCalledWith({
      invitation: reviewedInvitation(),
      comment: null,
      reviews: [
        { id: 'review-broker', scores: input.broker, moderation: approved },
        { id: 'review-agency', scores: input.agency, moderation: approved },
      ],
    })
    expect(view).toMatchObject({ state: 'REVIEWED', comment: null })
  })

  it('runs the filter again on the edited comment', async () => {
    const { useCase, repository, notifier } = setup(new Date('2026-12-12T12:00:00.000Z'))

    await useCase.execute({ ...input, comment: 'Me liga: 11 98888-7777' })

    const held: ReviewModerationChange = {
      contentFlags: ['PHONE'],
      moderationStatus: 'PENDING',
      receivedNoticeAt: noticedAt,
    }
    expect(repository.updateReviews).toHaveBeenCalledWith(
      expect.objectContaining({
        reviews: [
          { id: 'review-broker', scores: input.broker, moderation: held },
          { id: 'review-agency', scores: input.agency, moderation: held },
        ],
      }),
    )
    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('warns once the held review is cleaned by the author', async () => {
    const held = reviewedInvitation({
      reviews: [
        invitationReview('BROKER', { moderationStatus: 'PENDING', receivedNoticeAt: null }),
        invitationReview('AGENCY', { moderationStatus: 'PENDING', receivedNoticeAt: null }),
      ],
    })
    const { useCase, notifier } = setup(
      new Date('2026-12-12T12:00:00.000Z'),
      createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(held) }),
    )

    await useCase.execute(input)

    expect(notifier.reviewReceived).toHaveBeenCalledTimes(2)
  })

  it('does not warn again when a review held after the notice is cleaned', async () => {
    const heldAgain = reviewedInvitation({
      reviews: [
        invitationReview('BROKER', { moderationStatus: 'PENDING' }),
        invitationReview('AGENCY', { moderationStatus: 'PENDING' }),
      ],
    })
    const { useCase, notifier } = setup(
      new Date('2026-12-12T12:00:00.000Z'),
      createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(heldAgain) }),
    )

    await useCase.execute(input)

    expect(notifier.reviewReceived).not.toHaveBeenCalled()
  })

  it('refuses with 409 while a dispute is open on one of the reviews', async () => {
    const disputed = reviewedInvitation({
      reviews: [invitationReview('BROKER', { openDispute: true }), invitationReview('AGENCY')],
    })
    const { useCase, repository } = setup(
      new Date('2026-12-12T12:00:00.000Z'),
      createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(disputed) }),
    )

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewLockedByModerationError)
    expect(repository.updateReviews).not.toHaveBeenCalled()
  })

  it('refuses with 409 after the moderation decided', async () => {
    const decided = reviewedInvitation({
      reviews: [
        invitationReview('BROKER', { moderatedAt: issuedAt }),
        invitationReview('AGENCY', { moderatedAt: issuedAt }),
      ],
    })
    const { useCase, repository } = setup(
      new Date('2026-12-12T12:00:00.000Z'),
      createInvitationRepository({ findByTokenHash: vi.fn().mockResolvedValue(decided) }),
    )

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewLockedByModerationError)
    expect(repository.updateReviews).not.toHaveBeenCalled()
  })

  it('recusa depois do 7º dia', async () => {
    const { useCase, repository } = setup(new Date('2026-12-19T03:00:00.000Z'))

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewEditWindowClosedError)
    expect(repository.updateReviews).not.toHaveBeenCalled()
  })

  it('recusa editar convite cancelado', async () => {
    const { useCase } = setup(
      issuedAt,
      createInvitationRepository({
        findByTokenHash: vi.fn().mockResolvedValue(reviewedInvitation({ canceledAt: issuedAt })),
      }),
    )

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ReviewEditWindowClosedError)
  })
})

describe('GetVisitReviewInvitationUseCase', () => {
  it('mostra à equipe o estado, o e-mail mascarado e o link do convite', async () => {
    const repository = createInvitationRepository({
      findByVisit: vi.fn().mockResolvedValue(storedInvitation()),
    })
    const useCase = new GetVisitReviewInvitationUseCase(
      repository,
      createInvitationTokens(),
      () => issuedAt,
    )

    await expect(useCase.execute('tenant-1', 'visit-1')).resolves.toEqual({
      state: 'OPEN',
      maskedEmail: 'l•••@mail.com',
      phone: '(11) 98888-7777',
      token: 'token-invitation-1',
      expiresAt: storedInvitation().expiresAt,
      createdAt: issuedAt,
    })
    expect(repository.findByVisit).toHaveBeenCalledWith('tenant-1', 'visit-1')
  })

  it('devolve nada quando a visita não tem convite', async () => {
    const useCase = new GetVisitReviewInvitationUseCase(
      createInvitationRepository(),
      createInvitationTokens(),
    )

    await expect(useCase.execute('tenant-1', 'visit-1')).resolves.toBeNull()
  })
})

describe('CancelVisitReviewInvitationUseCase', () => {
  it('cancela o convite da visita com quem fez a mudança', async () => {
    const repository = createInvitationRepository()
    const change = { tenantId: 'tenant-1', visitId: 'visit-1', actorUserId: 'agent-1' }

    await expect(new CancelVisitReviewInvitationUseCase(repository).execute(change)).resolves.toBe(
      true,
    )
    expect(repository.cancel).toHaveBeenCalledWith(change)
  })
})
