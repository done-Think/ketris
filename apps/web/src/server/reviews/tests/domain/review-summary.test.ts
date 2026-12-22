import { describe, expect, it } from 'vitest'

import { summarizeSubjectReviews } from '../../domain/review-summary'

const at = new Date('2026-12-01T12:00:00.000Z')

describe('summarizeSubjectReviews', () => {
  it('soma a nota geral, os atendimentos avaliados e a nota de cada critério', () => {
    const summary = summarizeSubjectReviews('provider-1', [
      {
        id: 'review-1',
        sourceId: 'ticket-1',
        createdAt: at,
        scores: [
          { criterion: 'QUALITY', score: 5 },
          { criterion: 'DEADLINE', score: 4 },
          { criterion: 'PRICE', score: 3 },
        ],
      },
      {
        id: 'review-2',
        sourceId: 'ticket-1',
        createdAt: at,
        scores: [
          { criterion: 'SERVICE', score: 2 },
          { criterion: 'RESOLUTION', score: 1 },
        ],
      },
      {
        id: 'review-3',
        sourceId: 'ticket-2',
        createdAt: at,
        scores: [
          { criterion: 'QUALITY', score: 4 },
          { criterion: 'DEADLINE', score: 4 },
          { criterion: 'PRICE', score: 4 },
        ],
      },
    ])

    expect(summary).toEqual({
      subjectId: 'provider-1',
      rating: { average: 3.2, count: 3 },
      sourceCount: 2,
      criteria: [
        { criterion: 'QUALITY', average: 4.5, count: 2 },
        { criterion: 'DEADLINE', average: 4, count: 2 },
        { criterion: 'PRICE', average: 3.5, count: 2 },
        { criterion: 'SERVICE', average: 2, count: 1 },
        { criterion: 'RESOLUTION', average: 1, count: 1 },
      ],
      reviewAverages: [4, 1.5, 4],
    })
  })

  it('devolve sem nota e sem critérios quem não tem avaliação', () => {
    expect(summarizeSubjectReviews('provider-2', [])).toEqual({
      subjectId: 'provider-2',
      rating: { average: null, count: 0 },
      sourceCount: 0,
      criteria: [],
      reviewAverages: [],
    })
  })
})
