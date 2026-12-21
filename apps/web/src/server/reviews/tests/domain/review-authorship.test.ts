import { describe, expect, it } from 'vitest'

import { authoredReviewQuery } from '../../domain/review-authorship'
import { agencyOwner, renter } from '../fixtures/review'

describe('authoredReviewQuery', () => {
  it('limita a busca ao tenant de quem edita quando é da equipe da imobiliária', () => {
    expect(authoredReviewQuery('review-1', agencyOwner)).toEqual({
      reviewId: 'review-1',
      authorUserId: 'owner-1',
      tenantId: 'tenant-1',
    })
  })

  it('não usa o tenant de sistema do inquilino, porque a avaliação fica no tenant do evento', () => {
    expect(authoredReviewQuery('review-1', renter)).toEqual({
      reviewId: 'review-1',
      authorUserId: renter.userId,
      tenantId: null,
    })
  })
})
