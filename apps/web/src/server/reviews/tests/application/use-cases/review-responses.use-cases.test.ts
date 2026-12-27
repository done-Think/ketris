import { describe, expect, it, vi } from 'vitest'

import { DisputeReviewUseCase } from '../../../application/use-cases/dispute-review.use-case'
import { ListReceivedReviewsUseCase } from '../../../application/use-cases/list-received-reviews.use-case'
import { ReplyToReviewUseCase } from '../../../application/use-cases/reply-to-review.use-case'
import { UpdateReviewReplyUseCase } from '../../../application/use-cases/update-review-reply.use-case'
import {
  ReviewDisputeExistsError,
  ReviewLockedByModerationError,
  ReviewNotFoundError,
  ReviewReplyEditWindowClosedError,
  ReviewReplyExistsError,
} from '../../../domain/errors'
import { ForbiddenError } from '@server/shared/errors'
import {
  broker,
  brokerReview,
  createResponseRepository,
  lastReplyEditMoment,
  otherTenantOwner,
  owner,
  receivedReview,
  replyEditClosedAt,
  storedDispute,
  storedReply,
} from '../../fixtures/review-moderation'

describe('ListReceivedReviewsUseCase', () => {
  it('lists the agency reviews of the OWNER tenant with what each one allows', async () => {
    const repository = createResponseRepository(
      receivedReview({ moderationStatus: 'COMMENT_HIDDEN', reply: storedReply() }),
    )
    const useCase = new ListReceivedReviewsUseCase(repository, () => lastReplyEditMoment)

    const page = await useCase.execute({
      actor: owner,
      subject: 'agency',
      filter: 'unanswered',
      page: 2,
      pageSize: 5,
    })

    expect(repository.listReceived).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      subjectTypes: ['AGENCY', 'BROKER'],
      subjectBrokerId: null,
      filter: 'unanswered',
      page: 2,
      pageSize: 5,
    })
    expect(page).toMatchObject({ total: 1, page: 2, pageSize: 5 })
    expect(page.items[0]).toMatchObject({
      id: 'review-1',
      subjectType: 'AGENCY',
      subjectName: 'Morada Prime',
      reviewerType: 'VISITOR',
      score: 4,
      comment: null,
      commentHidden: true,
      commentPublic: false,
      reply: { body: 'Obrigado pela visita!', editableUntil: replyEditClosedAt },
      permissions: { reply: false, editReply: false, dispute: true },
    })
  })

  it('shows the OWNER the broker reviews of the agency with the name and the right actions', async () => {
    const repository = createResponseRepository(null, {
      listReceived: vi.fn().mockResolvedValue({
        items: [brokerReview(), brokerReview({ id: 'review-3', subjectActive: false })],
        total: 2,
      }),
    })
    const useCase = new ListReceivedReviewsUseCase(repository, () => lastReplyEditMoment)

    const page = await useCase.execute({
      actor: owner,
      subject: 'agency',
      filter: 'all',
      page: 1,
      pageSize: 10,
    })

    expect(page.items).toEqual([
      expect.objectContaining({
        id: 'review-2',
        subjectType: 'BROKER',
        subjectName: 'Rui Corretor',
        permissions: { reply: false, editReply: false, dispute: true },
      }),
      expect.objectContaining({
        id: 'review-3',
        subjectType: 'BROKER',
        permissions: { reply: true, editReply: false, dispute: true },
      }),
    ])
  })

  it('a broker sees only the own reviews and never the agency list', async () => {
    const repository = createResponseRepository(brokerReview())
    const useCase = new ListReceivedReviewsUseCase(repository, () => lastReplyEditMoment)

    await useCase.execute({
      actor: broker,
      subject: 'broker',
      filter: 'all',
      page: 1,
      pageSize: 10,
    })

    expect(repository.listReceived).toHaveBeenCalledWith(
      expect.objectContaining({ subjectTypes: ['BROKER'], subjectBrokerId: 'broker-1' }),
    )
    await expect(
      useCase.execute({ actor: broker, subject: 'agency', filter: 'all', page: 1, pageSize: 10 }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('ReplyToReviewUseCase', () => {
  it('saves the reply of the OWNER and holds it when the filter catches something', async () => {
    const repository = createResponseRepository()
    const useCase = new ReplyToReviewUseCase(repository)

    const reply = await useCase.execute({
      actor: owner,
      reviewId: 'review-1',
      body: 'Chama no 11 98888-7777',
    })

    expect(repository.findReceived).toHaveBeenCalledWith('tenant-1', 'review-1')
    expect(repository.createReply).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      reviewId: 'review-1',
      authorUserId: 'owner-1',
      body: 'Chama no 11 98888-7777',
      contentFlags: ['PHONE'],
      moderationStatus: 'PENDING',
    })
    expect(reply.moderationStatus).toBe('PENDING')
  })

  it('refuses a second reply and another tenant without writing', async () => {
    const answered = createResponseRepository(receivedReview({ reply: storedReply() }))
    const otherTenant = createResponseRepository(null)

    await expect(
      new ReplyToReviewUseCase(answered).execute({ actor: owner, reviewId: 'review-1', body: 'x' }),
    ).rejects.toBeInstanceOf(ReviewReplyExistsError)
    await expect(
      new ReplyToReviewUseCase(otherTenant).execute({
        actor: otherTenantOwner,
        reviewId: 'review-1',
        body: 'x',
      }),
    ).rejects.toBeInstanceOf(ReviewNotFoundError)
    expect(otherTenant.findReceived).toHaveBeenCalledWith('tenant-9', 'review-1')
    expect(answered.createReply).not.toHaveBeenCalled()
  })
})

describe('UpdateReviewReplyUseCase', () => {
  const answered = () => createResponseRepository(receivedReview({ reply: storedReply() }))

  it('edits the reply within 7 days and runs the filter again', async () => {
    const repository = answered()
    const useCase = new UpdateReviewReplyUseCase(repository, () => lastReplyEditMoment)

    const reply = await useCase.execute({ actor: owner, reviewId: 'review-1', body: 'Valeu!' })

    expect(repository.updateReply).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      reviewId: 'review-1',
      updatedById: 'owner-1',
      body: 'Valeu!',
      contentFlags: [],
      moderationStatus: 'APPROVED',
    })
    expect(reply.body).toBe('Valeu!')
  })

  it('does not write when the text is the same', async () => {
    const repository = answered()
    const useCase = new UpdateReviewReplyUseCase(repository, () => lastReplyEditMoment)

    await useCase.execute({ actor: owner, reviewId: 'review-1', body: 'Obrigado pela visita!' })

    expect(repository.updateReply).not.toHaveBeenCalled()
  })

  it('refuses with 403 when the reply was written by someone else', async () => {
    const ownerAnswered = createResponseRepository(
      brokerReview({ reply: storedReply({ authorUserId: 'owner-1' }) }),
    )
    const brokerAnswered = createResponseRepository(
      brokerReview({ subjectActive: false, reply: storedReply({ authorUserId: 'broker-1' }) }),
    )

    await expect(
      new UpdateReviewReplyUseCase(ownerAnswered, () => lastReplyEditMoment).execute({
        actor: broker,
        reviewId: 'review-1',
        body: 'Novo',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      new UpdateReviewReplyUseCase(brokerAnswered, () => lastReplyEditMoment).execute({
        actor: owner,
        reviewId: 'review-1',
        body: 'Novo',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(ownerAnswered.updateReply).not.toHaveBeenCalled()
    expect(brokerAnswered.updateReply).not.toHaveBeenCalled()
  })

  it('refuses after the 7th day and when the moderation removed it in the meantime', async () => {
    const closed = new UpdateReviewReplyUseCase(answered(), () => replyEditClosedAt)
    const raced = new UpdateReviewReplyUseCase(
      createResponseRepository(receivedReview({ reply: storedReply() }), {
        updateReply: vi.fn().mockResolvedValue(null),
      }),
      () => lastReplyEditMoment,
    )

    await expect(
      closed.execute({ actor: owner, reviewId: 'review-1', body: 'Novo' }),
    ).rejects.toBeInstanceOf(ReviewReplyEditWindowClosedError)
    await expect(
      raced.execute({ actor: owner, reviewId: 'review-1', body: 'Novo' }),
    ).rejects.toBeInstanceOf(ReviewLockedByModerationError)
  })
})

describe('DisputeReviewUseCase', () => {
  const input = {
    actor: owner,
    reviewId: 'review-1',
    reason: 'FAKE' as const,
    details: 'Esta pessoa nunca visitou nenhum imóvel conosco.',
  }

  it('records the dispute of the OWNER on a broker review', async () => {
    const repository = createResponseRepository(brokerReview())

    const dispute = await new DisputeReviewUseCase(repository).execute({
      ...input,
      reviewId: 'review-2',
    })

    expect(repository.createDispute).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      reviewId: 'review-2',
      requestedById: 'owner-1',
      reason: 'FAKE',
      details: input.details,
    })
    expect(dispute).toMatchObject({ reason: 'FAKE', outcome: null, decidedAt: null })
  })

  it('accepts only one dispute per review', async () => {
    const repository = createResponseRepository(receivedReview({ dispute: storedDispute() }))

    await expect(new DisputeReviewUseCase(repository).execute(input)).rejects.toBeInstanceOf(
      ReviewDisputeExistsError,
    )
    expect(repository.createDispute).not.toHaveBeenCalled()
  })
})
