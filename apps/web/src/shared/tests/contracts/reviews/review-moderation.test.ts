import { describe, expect, it } from 'vitest'

import {
  isModerationReasonAllowed,
  moderationReasonsFor,
} from '../../../contracts/reviews/review-moderation'

describe('moderationReasonsFor', () => {
  it.each(['APPROVE', 'KEEP', 'APPROVE_REPLY'] as const)(
    'only allows NO_VIOLATION for %s',
    (action) => {
      expect(moderationReasonsFor(action)).toEqual(['NO_VIOLATION'])
      expect(isModerationReasonAllowed(action, 'OFFENSIVE')).toBe(false)
    },
  )

  it.each(['HIDE_COMMENT', 'REMOVE', 'REMOVE_REPLY'] as const)(
    'requires a violation for %s',
    (action) => {
      expect(moderationReasonsFor(action)).toEqual([
        'OFFENSIVE',
        'PERSONAL_DATA',
        'FAKE',
        'OFF_TOPIC',
      ])
      expect(isModerationReasonAllowed(action, 'NO_VIOLATION')).toBe(false)
      expect(isModerationReasonAllowed(action, 'PERSONAL_DATA')).toBe(true)
    },
  )
})
