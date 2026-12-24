import { describe, expect, it, vi } from 'vitest'

import { ReviewNotFoundError } from '@server/reviews/public/review-errors'

import { ContractReviewSource } from '../../../application/contract-review-source'
import type { ContractRepository } from '../../../application/ports/contract-repository.port'
import type { ContractReviewRepository } from '../../../application/ports/contract-review-repository.port'
import type { ContractReviews } from '../../../application/ports/contract-reviews.port'
import { GetContractReviewUseCase } from '../../../application/use-cases/get-contract-review.use-case'
import { ListContractReviewPromptsUseCase } from '../../../application/use-cases/list-contract-review-prompts.use-case'
import { NotifyContractReviewPeriodsUseCase } from '../../../application/use-cases/notify-contract-review-periods.use-case'
import { RateContractUseCase } from '../../../application/use-cases/rate-contract.use-case'
import { UpdateContractReviewUseCase } from '../../../application/use-cases/update-contract-review.use-case'
import { ContractNotFoundError } from '../../../domain/errors'
import type { ReviewView, SourceReviewView } from '../../../types/contract-review'
import { contractFixture, contractParty } from '../../fixtures/contract'

const now = new Date('2031-07-05T12:00:00.000Z')
const contract = contractFixture({
  status: 'ACTIVE',
  startDate: new Date('2031-01-01'),
  parties: [contractParty({ id: 'renter', role: 'RENTER', userId: 'renter-user' })],
})
const renterInput = {
  actorTenantId: 'system',
  actorId: 'renter-user',
  actorRole: 'RENTER' as const,
  contractId: 'contract',
}
const review: ReviewView = {
  id: 'review',
  subject: { type: 'AGENCY', id: 'agency' },
  source: { type: 'CONTRACT', id: 'contract' },
  status: 'PUBLISHED',
  score: 4,
  scores: [{ criterion: 'OVERALL', score: 4 }],
  comment: null,
  commentPublic: true,
  moderationStatus: 'APPROVED',
  createdAt: new Date('2031-07-05T12:00:00.000Z'),
  updatedAt: new Date('2031-07-05T12:00:00.000Z'),
  editableUntil: new Date('2031-07-12T12:00:00.000Z'),
  canEdit: true,
}
const openView: SourceReviewView = {
  criteria: ['OVERALL'],
  reviewableUntil: new Date('2031-08-01T03:00:00.000Z'),
  canReview: true,
  review: null,
}

function setup(found: typeof contract | null = contract) {
  const repository = { findById: vi.fn().mockResolvedValue(found) } as unknown as ContractRepository
  const reviews: ContractReviews = {
    find: vi.fn().mockResolvedValue(openView),
    create: vi.fn().mockResolvedValue(review),
    update: vi.fn().mockResolvedValue(review),
  }
  return { repository, reviews }
}

describe('ContractReviewSource', () => {
  it('lê o contrato no escopo de quem avalia e devolve a participação', async () => {
    const { repository } = setup()

    const participation = await new ContractReviewSource(repository, () => now).findParticipation(
      'contract',
      { userId: 'renter-user', role: 'RENTER', tenantId: 'system' },
    )

    expect(repository.findById).toHaveBeenCalledWith('contract', {
      kind: 'party',
      userId: 'renter-user',
    })
    expect(participation).toMatchObject({ reviewerType: 'RENTER', period: { key: 'S1' } })
  })

  it('devolve nada quando o contrato não aparece para a pessoa', async () => {
    const { repository } = setup(null)

    expect(
      await new ContractReviewSource(repository, () => now).findParticipation('contract', {
        userId: 'renter-user',
        role: 'RENTER',
        tenantId: 'system',
      }),
    ).toBeNull()
  })
})

describe('GetContractReviewUseCase', () => {
  it('mostra o período aberto, os critérios opcionais e o tipo de quem avalia', async () => {
    const { repository, reviews } = setup()

    expect(
      await new GetContractReviewUseCase(repository, reviews, () => now).execute(renterInput),
    ).toEqual({
      ...openView,
      optionalCriteria: ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'],
      period: { key: 'S1', moment: 'PERIODIC' },
      reviewerType: 'RENTER',
    })
    expect(reviews.find).toHaveBeenCalledWith(
      { userId: 'renter-user', role: 'RENTER', tenantId: 'system' },
      'contract',
    )
  })

  it('não oferece critérios opcionais a quem não pode avaliar', async () => {
    const { repository, reviews } = setup()
    vi.mocked(reviews.find).mockResolvedValue({ ...openView, criteria: [], canReview: false })

    expect(
      (await new GetContractReviewUseCase(repository, reviews, () => now).execute(renterInput))
        .optionalCriteria,
    ).toEqual([])
  })

  it('responde 404 para contrato de fora do escopo', async () => {
    const { repository, reviews } = setup(null)

    await expect(
      new GetContractReviewUseCase(repository, reviews, () => now).execute(renterInput),
    ).rejects.toBeInstanceOf(ContractNotFoundError)
    expect(reviews.find).not.toHaveBeenCalled()
  })
})

describe('RateContractUseCase e UpdateContractReviewUseCase', () => {
  const scores = [{ criterion: 'OVERALL' as const, score: 4 }]

  it('cria a avaliação do contrato lido no escopo de quem avalia', async () => {
    const { repository, reviews } = setup()

    await new RateContractUseCase(repository, reviews).execute({
      ...renterInput,
      scores,
      comment: 'ok',
    })

    expect(reviews.create).toHaveBeenCalledWith({
      actor: { userId: 'renter-user', role: 'RENTER', tenantId: 'system' },
      contractId: 'contract',
      scores,
      comment: 'ok',
    })
  })

  it('não cria para contrato de fora do escopo', async () => {
    const { repository, reviews } = setup(null)

    await expect(
      new RateContractUseCase(repository, reviews).execute({ ...renterInput, scores }),
    ).rejects.toBeInstanceOf(ContractNotFoundError)
    expect(reviews.create).not.toHaveBeenCalled()
  })

  it('edita a avaliação do período e recusa quando ainda não existe', async () => {
    const { repository, reviews } = setup()
    const useCase = new UpdateContractReviewUseCase(repository, reviews)

    await expect(useCase.execute({ ...renterInput, scores })).rejects.toBeInstanceOf(
      ReviewNotFoundError,
    )
    vi.mocked(reviews.find).mockResolvedValue({ ...openView, review })
    await useCase.execute({ ...renterInput, scores })
    expect(reviews.update).toHaveBeenCalledWith(
      expect.objectContaining({ reviewId: 'review', scores }),
    )
  })
})

describe('ListContractReviewPromptsUseCase', () => {
  function promptsSetup() {
    const { repository, reviews } = setup()
    const reviewRepository: ContractReviewRepository = {
      listReviewableContractIds: vi.fn().mockResolvedValue(['contract']),
      listNoticeCandidates: vi.fn(),
      claimNotice: vi.fn(),
    }
    const useCase = new ListContractReviewPromptsUseCase(
      repository,
      reviewRepository,
      reviews,
      () => now,
    )
    return { repository, reviews, reviewRepository, useCase }
  }

  it('lista os convites abertos do inquilino, sem filtrar por tenant', async () => {
    const { reviewRepository, useCase } = promptsSetup()

    expect(await useCase.execute(renterInput)).toEqual([
      {
        contractId: 'contract',
        contractCode: 'CTR-2031-0001',
        propertyTitle: 'Apartamento',
        agencyName: 'Imobiliária',
        period: 'S1',
        moment: 'PERIODIC',
        reviewableUntil: new Date('2031-08-01T03:00:00.000Z'),
      },
    ])
    expect(reviewRepository.listReviewableContractIds).toHaveBeenCalledWith({
      userId: 'renter-user',
      tenantId: null,
      closedSince: new Date('2031-06-04T12:00:00.000Z'),
    })
  })

  it('filtra o proprietário pelo tenant da conta', async () => {
    const { reviewRepository, useCase } = promptsSetup()

    await useCase.execute({
      actorTenantId: 'agency',
      actorId: 'owner',
      actorRole: 'PROPERTY_OWNER',
    })

    expect(reviewRepository.listReviewableContractIds).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'owner', tenantId: 'agency' }),
    )
  })

  it('não lista nada para o corretor', async () => {
    const { reviewRepository, useCase } = promptsSetup()

    expect(
      await useCase.execute({ actorTenantId: 'agency', actorId: 'staff', actorRole: 'AGENT' }),
    ).toEqual([])
    expect(reviewRepository.listReviewableContractIds).not.toHaveBeenCalled()
  })

  it('procura o locador com conta própria em qualquer imobiliária', async () => {
    const { reviewRepository, useCase } = promptsSetup()

    await useCase.execute({
      actorTenantId: 'landlord',
      actorId: 'landlord-user',
      actorRole: 'OWNER',
    })

    expect(reviewRepository.listReviewableContractIds).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'landlord-user', tenantId: null }),
    )
  })

  it('tira o convite já respondido', async () => {
    const { reviews, useCase } = promptsSetup()
    vi.mocked(reviews.find).mockResolvedValue({ ...openView, canReview: false, review })

    expect(await useCase.execute(renterInput)).toEqual([])
  })
})

describe('NotifyContractReviewPeriodsUseCase', () => {
  const candidate = {
    contractId: 'contract',
    tenantId: 'agency',
    status: 'ACTIVE' as const,
    startDate: new Date('2031-01-01'),
    closedAt: null,
    reviewers: [
      {
        userId: 'a',
        partyRole: 'RENTER' as const,
        userRole: 'RENTER' as const,
        userTenantId: 'system',
      },
      {
        userId: 'b',
        partyRole: 'RENTER' as const,
        userRole: 'RENTER' as const,
        userTenantId: 'system',
      },
    ],
  }

  function notifySetup() {
    const repository = {
      listNoticeCandidates: vi.fn().mockResolvedValue([candidate]),
      claimNotice: vi.fn().mockResolvedValue(true),
    }
    const notifier = { reviewOpen: vi.fn().mockResolvedValue(undefined) }
    const failures = { report: vi.fn() }
    return {
      repository,
      notifier,
      failures,
      useCase: new NotifyContractReviewPeriodsUseCase(repository, notifier, failures),
    }
  }

  it('grava o aviso antes de mandar e manda um para cada pessoa', async () => {
    const { repository, notifier, useCase } = notifySetup()

    expect(await useCase.notifyOpenPeriods(now)).toBe(2)
    expect(repository.listNoticeCandidates).toHaveBeenCalledWith(
      new Date('2031-06-04T12:00:00.000Z'),
    )
    expect(repository.claimNotice.mock.invocationCallOrder[0]).toBeLessThan(
      notifier.reviewOpen.mock.invocationCallOrder[0],
    )
    expect(notifier.reviewOpen).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'a',
        userTenantId: 'system',
        period: 'S1',
        moment: 'PERIODIC',
      }),
    )
  })

  it('não repete o aviso já gravado por outra execução', async () => {
    const { repository, notifier, useCase } = notifySetup()
    repository.claimNotice.mockResolvedValueOnce(false)

    expect(await useCase.notifyOpenPeriods(now)).toBe(1)
    expect(notifier.reviewOpen).toHaveBeenCalledTimes(1)
  })

  it('reporta a falha de um aviso e segue para os outros', async () => {
    const { notifier, failures, useCase } = notifySetup()
    notifier.reviewOpen.mockRejectedValueOnce(new Error('falhou'))

    expect(await useCase.notifyOpenPeriods(now)).toBe(1)
    expect(failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'contracts', operation: 'review_notice' }),
    )
  })
})
