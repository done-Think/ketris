import { ReviewNotFoundError } from '@server/reviews/public/review-errors'
import { describe, expect, it, vi } from 'vitest'

import type { MaintenanceTicketReviews } from '../../../application/ports/maintenance-ticket-reviews.port'
import { GetMaintenanceTicketReviewUseCase } from '../../../application/use-cases/get-maintenance-ticket-review.use-case'
import { RateMaintenanceTicketUseCase } from '../../../application/use-cases/rate-maintenance-ticket.use-case'
import { UpdateMaintenanceTicketReviewUseCase } from '../../../application/use-cases/update-maintenance-ticket-review.use-case'
import { MaintenanceTicketNotFoundError } from '../../../domain/errors'
import type { ReviewView, SourceReviewView } from '../../../types/maintenance-review'
import { actor, admin, renter, repository, ticket } from '../../fixtures/maintenance-ticket'

const review: ReviewView = {
  id: 'review-1',
  subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
  source: { type: 'MAINTENANCE_TICKET', id: ticket.id },
  status: 'PUBLISHED',
  score: 4.5,
  scores: [
    { criterion: 'SERVICE', score: 5 },
    { criterion: 'RESOLUTION', score: 4 },
  ],
  comment: null,
  commentPublic: false,
  moderationStatus: 'APPROVED',
  createdAt: new Date('2026-12-02T12:00:00.000Z'),
  updatedAt: new Date('2026-12-02T12:00:00.000Z'),
  editableUntil: new Date('2026-12-10T03:00:00.000Z'),
  canEdit: true,
}
const reviewed: SourceReviewView = {
  criteria: ['SERVICE', 'RESOLUTION'],
  reviewableUntil: new Date('2027-01-01T03:00:00.000Z'),
  canReview: false,
  review,
}
const rating = {
  scores: [
    { criterion: 'SERVICE' as const, score: 5 },
    { criterion: 'RESOLUTION' as const, score: 4 },
  ],
  comment: 'Resolveu rápido.',
}
const renterReviewer = { userId: 'renter', role: 'RENTER', tenantId: 'tenant-1' }
const strangerRenter = actor('RENTER', 'other-renter')

function reviewsPort(found: SourceReviewView = reviewed): MaintenanceTicketReviews {
  return {
    find: vi.fn().mockResolvedValue(found),
    create: vi.fn().mockResolvedValue(review),
    update: vi.fn().mockResolvedValue(review),
  }
}

describe('GetMaintenanceTicketReviewUseCase', () => {
  it('devolve a situação da avaliação de quem acessa o chamado', async () => {
    const reviews = reviewsPort()
    const useCase = new GetMaintenanceTicketReviewUseCase(repository(), reviews)

    await expect(useCase.execute({ ...renter, ticketId: ticket.id })).resolves.toBe(reviewed)
    expect(reviews.find).toHaveBeenCalledWith(renterReviewer, ticket.id)
  })

  it('responde o mesmo 404 de chamado inexistente para o inquilino de outro imóvel', async () => {
    const reviews = reviewsPort()
    const useCase = new GetMaintenanceTicketReviewUseCase(repository(), reviews)

    await expect(
      useCase.execute({ ...strangerRenter, ticketId: ticket.id }),
    ).rejects.toBeInstanceOf(MaintenanceTicketNotFoundError)
    expect(reviews.find).not.toHaveBeenCalled()
  })

  it('responde o mesmo 404 para chamado de outra imobiliária', async () => {
    const reviews = reviewsPort()
    const useCase = new GetMaintenanceTicketReviewUseCase(
      repository({ tenantId: 'tenant-2' }),
      reviews,
    )

    await expect(useCase.execute({ ...admin, ticketId: ticket.id })).rejects.toBeInstanceOf(
      MaintenanceTicketNotFoundError,
    )
    expect(reviews.find).not.toHaveBeenCalled()
  })
})

describe('RateMaintenanceTicketUseCase', () => {
  it('grava a avaliação de quem acessa o chamado, com as notas e o comentário enviados', async () => {
    const reviews = reviewsPort()
    const useCase = new RateMaintenanceTicketUseCase(repository(), reviews)

    await expect(useCase.execute({ ...renter, ticketId: ticket.id, ...rating })).resolves.toBe(
      review,
    )
    expect(reviews.create).toHaveBeenCalledWith({
      actor: renterReviewer,
      ticketId: ticket.id,
      ...rating,
    })
  })

  it('não grava nada para quem não acessa o chamado', async () => {
    const reviews = reviewsPort()
    const useCase = new RateMaintenanceTicketUseCase(
      repository({}, { findById: vi.fn().mockResolvedValue(null) }),
      reviews,
    )

    await expect(
      useCase.execute({ ...renter, ticketId: 'missing', ...rating }),
    ).rejects.toBeInstanceOf(MaintenanceTicketNotFoundError)
    expect(reviews.create).not.toHaveBeenCalled()
  })
})

describe('UpdateMaintenanceTicketReviewUseCase', () => {
  it('edita a avaliação que a própria pessoa fez neste chamado', async () => {
    const reviews = reviewsPort()
    const useCase = new UpdateMaintenanceTicketReviewUseCase(repository(), reviews)

    await expect(useCase.execute({ ...renter, ticketId: ticket.id, ...rating })).resolves.toBe(
      review,
    )
    expect(reviews.update).toHaveBeenCalledWith({
      actor: renterReviewer,
      reviewId: 'review-1',
      ...rating,
    })
  })

  it('responde avaliação não encontrada quando a pessoa ainda não avaliou o chamado', async () => {
    const reviews = reviewsPort({ ...reviewed, canReview: true, review: null })
    const useCase = new UpdateMaintenanceTicketReviewUseCase(repository(), reviews)

    await expect(
      useCase.execute({ ...renter, ticketId: ticket.id, ...rating }),
    ).rejects.toBeInstanceOf(ReviewNotFoundError)
    expect(reviews.update).not.toHaveBeenCalled()
  })

  it('não procura avaliação para quem não acessa o chamado', async () => {
    const reviews = reviewsPort()
    const useCase = new UpdateMaintenanceTicketReviewUseCase(repository(), reviews)

    await expect(
      useCase.execute({ ...strangerRenter, ticketId: ticket.id, ...rating }),
    ).rejects.toBeInstanceOf(MaintenanceTicketNotFoundError)
    expect(reviews.find).not.toHaveBeenCalled()
    expect(reviews.update).not.toHaveBeenCalled()
  })
})

describe('alerta de notas baixas depois de avaliar ou editar', () => {
  it('confere a sequência do prestador avaliado, no tenant do chamado, depois de gravar', async () => {
    const reviews = reviewsPort()
    const alerts = { reviewChanged: vi.fn() }

    await new RateMaintenanceTicketUseCase(repository(), reviews, alerts).execute({
      ...renter,
      ticketId: ticket.id,
      ...rating,
    })

    expect(alerts.reviewChanged).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      providerId: 'provider-1',
      reviewId: 'review-1',
      previousAverage: null,
    })
  })

  it('compara com a nota de antes da edição', async () => {
    const reviews = reviewsPort()
    const alerts = { reviewChanged: vi.fn() }

    await new UpdateMaintenanceTicketReviewUseCase(repository(), reviews, alerts).execute({
      ...renter,
      ticketId: ticket.id,
      ...rating,
    })

    expect(alerts.reviewChanged).toHaveBeenCalledWith(
      expect.objectContaining({ reviewId: 'review-1', previousAverage: 4.5 }),
    )
  })

  it('não confere nada quando a avaliação é recusada', async () => {
    const reviews = { ...reviewsPort(), create: vi.fn().mockRejectedValue(new Error('refused')) }
    const alerts = { reviewChanged: vi.fn() }

    await expect(
      new RateMaintenanceTicketUseCase(repository(), reviews, alerts).execute({
        ...renter,
        ticketId: ticket.id,
        ...rating,
      }),
    ).rejects.toThrow('refused')
    expect(alerts.reviewChanged).not.toHaveBeenCalled()
  })
})
