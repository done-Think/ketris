import { describe, expect, it } from 'vitest'

import {
  ReviewCommentTooLongError,
  ReviewCriteriaMismatchError,
  ReviewEditWindowClosedError,
  ReviewInvalidScoreError,
  ReviewNotEligibleError,
  ReviewWindowClosedError,
} from '@server/reviews/domain/errors'
import {
  assertReviewEditable,
  assertReviewWindowOpen,
  isReviewWindowOpen,
  normalizeReviewComment,
  normalizeReviewScores,
  reviewDeadline,
  reviewEditDeadline,
} from '@server/reviews/domain/review-policy'
import type { ReviewCriterion, ReviewScoreInput } from '@server/reviews/types/review'

const lastMillisecond = (deadline: Date) => new Date(deadline.getTime() - 1)

describe('reviewDeadline', () => {
  it('termina no fim do 30º dia em São Paulo, virando o mês e o ano', () => {
    const completedAt = new Date('2026-12-01T13:00:00.000Z')

    expect(reviewDeadline(completedAt)).toEqual(new Date('2027-01-01T03:00:00.000Z'))
  })

  it('conta o dia de São Paulo, mesmo quando o UTC já virou o dia', () => {
    const lateEveningInSaoPaulo = new Date('2026-12-01T02:30:00.000Z')

    expect(reviewDeadline(lateEveningInSaoPaulo)).toEqual(new Date('2026-12-31T03:00:00.000Z'))
  })

  it('passa por fevereiro sem perder dias', () => {
    const completedAt = new Date('2027-01-31T15:00:00.000Z')

    expect(reviewDeadline(completedAt)).toEqual(new Date('2027-03-03T03:00:00.000Z'))
  })
})

describe('assertReviewWindowOpen', () => {
  const completedAt = new Date('2026-12-01T13:00:00.000Z')
  const deadline = new Date('2027-01-01T03:00:00.000Z')

  it('aceita do momento da conclusão até o último instante do prazo', () => {
    expect(() => assertReviewWindowOpen(completedAt, completedAt)).not.toThrow()
    expect(() => assertReviewWindowOpen(completedAt, lastMillisecond(deadline))).not.toThrow()
  })

  it('recusa a partir da meia-noite de São Paulo depois do prazo', () => {
    expect(() => assertReviewWindowOpen(completedAt, deadline)).toThrow(ReviewWindowClosedError)
  })

  it('recusa antes da conclusão como quem não pode avaliar', () => {
    const before = new Date(completedAt.getTime() - 1)

    expect(() => assertReviewWindowOpen(completedAt, before)).toThrow(ReviewNotEligibleError)
  })
})

describe('isReviewWindowOpen', () => {
  const completedAt = new Date('2026-12-01T13:00:00.000Z')
  const deadline = new Date('2027-01-01T03:00:00.000Z')

  it('fica aberta da conclusão até o último instante do prazo, igual à recusa ao gravar', () => {
    expect(isReviewWindowOpen(completedAt, completedAt)).toBe(true)
    expect(isReviewWindowOpen(completedAt, lastMillisecond(deadline))).toBe(true)
    expect(isReviewWindowOpen(completedAt, deadline)).toBe(false)
    expect(isReviewWindowOpen(completedAt, new Date(completedAt.getTime() - 1))).toBe(false)
  })

  it('fica fechada sem conclusão', () => {
    expect(isReviewWindowOpen(null, completedAt)).toBe(false)
  })
})

describe('assertReviewEditable', () => {
  const createdAt = new Date('2026-12-21T12:00:00.000Z')

  it('permite editar até o fim do 7º dia em São Paulo', () => {
    const deadline = reviewEditDeadline(createdAt)

    expect(deadline).toEqual(new Date('2026-12-29T03:00:00.000Z'))
    expect(() => assertReviewEditable(createdAt, lastMillisecond(deadline))).not.toThrow()
  })

  it('recusa a edição depois do prazo', () => {
    expect(() => assertReviewEditable(createdAt, reviewEditDeadline(createdAt))).toThrow(
      ReviewEditWindowClosedError,
    )
  })
})

describe('normalizeReviewScores', () => {
  const criteria: ReviewCriterion[] = ['QUALITY', 'DEADLINE', 'PRICE']

  it('devolve as notas na ordem dos critérios pedidos', () => {
    const scores = normalizeReviewScores(
      [
        { criterion: 'PRICE', score: 3 },
        { criterion: 'QUALITY', score: 5 },
        { criterion: 'DEADLINE', score: 1 },
      ],
      criteria,
    )

    expect(scores).toEqual([
      { criterion: 'QUALITY', score: 5 },
      { criterion: 'DEADLINE', score: 1 },
      { criterion: 'PRICE', score: 3 },
    ])
  })

  it.each([0, 6, 4.5, Number.NaN])('recusa a nota %s', (score) => {
    expect(() =>
      normalizeReviewScores(
        [
          { criterion: 'QUALITY', score },
          { criterion: 'DEADLINE', score: 4 },
          { criterion: 'PRICE', score: 4 },
        ],
        criteria,
      ),
    ).toThrow(ReviewInvalidScoreError)
  })

  it('recusa critério faltando, sobrando ou repetido', () => {
    const missing: ReviewScoreInput[] = [
      { criterion: 'QUALITY', score: 4 },
      { criterion: 'DEADLINE', score: 4 },
    ]
    const extra: ReviewScoreInput[] = [
      ...missing,
      { criterion: 'PRICE', score: 4 },
      { criterion: 'SERVICE', score: 4 },
    ]
    const repeated: ReviewScoreInput[] = [...missing, { criterion: 'QUALITY', score: 4 }]

    for (const scores of [missing, extra, repeated]) {
      expect(() => normalizeReviewScores(scores, criteria)).toThrow(ReviewCriteriaMismatchError)
    }
  })
})

describe('normalizeReviewComment', () => {
  it('guarda o comentário sem espaços nas pontas e trata vazio como sem comentário', () => {
    expect(normalizeReviewComment('  Serviço caprichado.  ')).toBe('Serviço caprichado.')
    expect(normalizeReviewComment('   ')).toBeNull()
    expect(normalizeReviewComment(undefined)).toBeNull()
    expect(normalizeReviewComment(null)).toBeNull()
  })

  it('aceita exatamente 1000 caracteres e recusa 1001', () => {
    expect(normalizeReviewComment('a'.repeat(1000))).toHaveLength(1000)
    expect(() => normalizeReviewComment('a'.repeat(1001))).toThrow(ReviewCommentTooLongError)
  })

  it('conta emoji como um caractere, como o banco', () => {
    expect(normalizeReviewComment('👍'.repeat(1000))).toBe('👍'.repeat(1000))
    expect(() => normalizeReviewComment('👍'.repeat(1001))).toThrow(ReviewCommentTooLongError)
  })
})
