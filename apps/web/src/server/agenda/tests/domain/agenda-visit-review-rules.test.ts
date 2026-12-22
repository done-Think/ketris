import { describe, expect, it } from 'vitest'

import {
  isReviewableVisit,
  visitReviewInvitationAction,
} from '../../domain/agenda-visit-review-rules'

describe('agenda visit review rules', () => {
  it('only a visit with a client outside the team can be reviewed', () => {
    expect(isReviewableVisit({ type: 'VISIT', internal: false })).toBe(true)
    expect(isReviewableVisit({ type: 'VISIT', internal: true })).toBe(false)
    expect(isReviewableVisit({ type: 'MEETING', internal: false })).toBe(false)
  })

  it('a completed visit issues the invitation and a no-show cancels it', () => {
    const visit = { type: 'VISIT', internal: false } as const

    expect(visitReviewInvitationAction(visit, 'COMPLETED')).toBe('issue')
    expect(visitReviewInvitationAction(visit, 'NO_SHOW')).toBe('cancel')
    expect(visitReviewInvitationAction({ ...visit, internal: true }, 'COMPLETED')).toBeNull()
  })
})
