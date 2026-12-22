import { describe, expect, it } from 'vitest'

import { ReviewCriteriaMismatchError } from '@server/reviews/domain/errors'
import { editableReviewCriteria } from '@server/reviews/domain/review-criteria-rule'
import { headlineFirst, reviewHeadlineScores } from '@server/reviews/domain/review-headline'
import { normalizeReviewScores } from '@server/reviews/domain/review-policy'
import {
  publicContractCriteria,
  ratingsByReviewerType,
  reviewerTypeOf,
} from '@server/reviews/domain/public-review-summary'
import type { PublicSubjectReview } from '@server/reviews/types/review-application'

const required = ['OVERALL'] as const
const optional = ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'] as const

describe('normalizeReviewScores com critérios opcionais', () => {
  it('aceita só a nota geral e ordena os opcionais na ordem do contrato', () => {
    expect(normalizeReviewScores([{ criterion: 'OVERALL', score: 4 }], required, optional)).toEqual(
      [{ criterion: 'OVERALL', score: 4 }],
    )
    expect(
      normalizeReviewScores(
        [
          { criterion: 'BILLING_CLARITY', score: 3 },
          { criterion: 'OVERALL', score: 4 },
        ],
        required,
        optional,
      ),
    ).toEqual([
      { criterion: 'OVERALL', score: 4 },
      { criterion: 'BILLING_CLARITY', score: 3 },
    ])
  })

  it('recusa sem a nota geral, com critério repetido ou de fora', () => {
    expect(() =>
      normalizeReviewScores([{ criterion: 'SERVICE', score: 4 }], required, optional),
    ).toThrow(ReviewCriteriaMismatchError)
    expect(() =>
      normalizeReviewScores(
        [
          { criterion: 'OVERALL', score: 4 },
          { criterion: 'OVERALL', score: 5 },
        ],
        required,
        optional,
      ),
    ).toThrow(ReviewCriteriaMismatchError)
    expect(() =>
      normalizeReviewScores(
        [
          { criterion: 'OVERALL', score: 4 },
          { criterion: 'QUALITY', score: 5 },
        ],
        required,
        optional,
      ),
    ).toThrow(ReviewCriteriaMismatchError)
  })
})

describe('reviewHeadlineScores', () => {
  it('usa só a nota geral quando ela existe', () => {
    expect(
      reviewHeadlineScores([
        { criterion: 'OVERALL', score: 2 },
        { criterion: 'SERVICE', score: 5 },
      ]),
    ).toEqual([2])
  })

  it('mantém todas as notas nas avaliações sem nota geral', () => {
    expect(
      reviewHeadlineScores([
        { criterion: 'QUALITY', score: 4 },
        { criterion: 'PRICE', score: 2 },
      ]),
    ).toEqual([4, 2])
  })
})

describe('headlineFirst', () => {
  it('põe a nota geral na frente e mantém a ordem das outras', () => {
    expect(
      headlineFirst([
        { criterion: 'SERVICE', score: 5 },
        { criterion: 'BILLING_CLARITY', score: 3 },
        { criterion: 'OVERALL', score: 2 },
      ]).map(({ criterion }) => criterion),
    ).toEqual(['OVERALL', 'SERVICE', 'BILLING_CLARITY'])
  })
})

describe('editableReviewCriteria', () => {
  it('na edição do contrato, a nota geral segue obrigatória e o resto opcional', () => {
    expect(
      editableReviewCriteria({
        source: { type: 'CONTRACT', id: 'contract' },
        scores: [{ criterion: 'OVERALL', score: 4 }],
      }),
    ).toEqual({ required: ['OVERALL'], optional: [...optional] })
  })

  it('nas outras origens, exige os mesmos critérios já avaliados', () => {
    expect(
      editableReviewCriteria({
        source: { type: 'MAINTENANCE_TICKET', id: 'ticket' },
        scores: [{ criterion: 'QUALITY', score: 4 }],
      }),
    ).toEqual({ required: ['QUALITY'], optional: [] })
  })
})

const review = (
  overrides: Partial<PublicSubjectReview> & Pick<PublicSubjectReview, 'scores'>,
): PublicSubjectReview => ({ reviewerType: null, sourceType: 'VISIT', ...overrides })

describe('resumo público por tipo de avaliador', () => {
  it('trata a visita antiga sem tipo como visitante', () => {
    expect(reviewerTypeOf(review({ scores: [] }))).toBe('VISITOR')
    expect(reviewerTypeOf(review({ sourceType: 'MAINTENANCE_TICKET', scores: [] }))).toBeNull()
  })

  it('só mostra a nota do tipo com pelo menos 3 avaliações e deixa o corretor sem separação', () => {
    const renters = [5, 4, 4].map((score) =>
      review({
        reviewerType: 'RENTER',
        sourceType: 'CONTRACT',
        scores: [
          { criterion: 'OVERALL', score },
          { criterion: 'SERVICE', score: 1 },
        ],
      }),
    )
    const landlords = [
      review({
        reviewerType: 'LANDLORD',
        sourceType: 'CONTRACT',
        scores: [{ criterion: 'OVERALL', score: 2 }],
      }),
    ]

    expect(ratingsByReviewerType('AGENCY', [...renters, ...landlords])).toEqual([
      { type: 'RENTER', rating: { average: 4.3, count: 3 }, count: 3 },
      { type: 'LANDLORD', rating: null, count: 1 },
      { type: 'VISITOR', rating: null, count: 0 },
    ])
    expect(ratingsByReviewerType('BROKER', renters)).toEqual([])
  })

  it('tira a média dos critérios só das avaliações de contrato', () => {
    const contract = (score: number) =>
      review({
        reviewerType: 'RENTER',
        sourceType: 'CONTRACT',
        scores: [
          { criterion: 'OVERALL', score: 5 },
          { criterion: 'SERVICE', score },
        ],
      })

    expect(
      publicContractCriteria([
        contract(5),
        contract(4),
        contract(3),
        review({ scores: [{ criterion: 'SERVICE', score: 1 }] }),
      ]),
    ).toEqual([{ criterion: 'SERVICE', average: 4, count: 3 }])
  })
})
