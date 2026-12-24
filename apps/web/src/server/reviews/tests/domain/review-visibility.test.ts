import { describe, expect, it } from 'vitest'

import { ReviewLockedByModerationError } from '../../domain/errors'
import {
  combinedModerationStatus,
  commentShownToSubject,
  countsInRating,
  editedReviewModeration,
  isCommentPublic,
  isLockedByModeration,
  newReviewModeration,
  receivedNoticeMoment,
} from '../../domain/review-visibility'
import { now, storedReview } from '../fixtures/review'

const publicAgencyReview = storedReview({
  subject: { type: 'AGENCY', id: 'tenant-1' },
  comment: 'Atendimento atencioso.',
  commentVisibility: 'PUBLIC',
})

describe('review visibility', () => {
  it('counts in the rating only published reviews that are approved or with the comment hidden', () => {
    expect(countsInRating({ status: 'PUBLISHED', moderationStatus: 'APPROVED' })).toBe(true)
    expect(countsInRating({ status: 'PUBLISHED', moderationStatus: 'COMMENT_HIDDEN' })).toBe(true)
    expect(countsInRating({ status: 'PUBLISHED', moderationStatus: 'PENDING' })).toBe(false)
    expect(countsInRating({ status: 'PUBLISHED', moderationStatus: 'REMOVED' })).toBe(false)
    expect(countsInRating({ status: 'HIDDEN', moderationStatus: 'APPROVED' })).toBe(false)
  })

  it('shows a comment publicly only when approved, public, filled and about an agency or a broker', () => {
    expect(isCommentPublic(publicAgencyReview)).toBe(true)
    expect(isCommentPublic({ ...publicAgencyReview, subject: { type: 'BROKER' } })).toBe(true)
    expect(isCommentPublic({ ...publicAgencyReview, moderationStatus: 'COMMENT_HIDDEN' })).toBe(
      false,
    )
    expect(isCommentPublic({ ...publicAgencyReview, moderationStatus: 'PENDING' })).toBe(false)
    expect(isCommentPublic({ ...publicAgencyReview, commentVisibility: 'TENANT_ONLY' })).toBe(false)
    expect(isCommentPublic({ ...publicAgencyReview, comment: null })).toBe(false)
    expect(isCommentPublic({ ...publicAgencyReview, status: 'HIDDEN' })).toBe(false)
    expect(
      isCommentPublic({
        ...publicAgencyReview,
        subject: { type: 'MAINTENANCE_PROVIDER' },
      }),
    ).toBe(false)
  })

  it('hides the comment from the reviewed one when the moderation hid it', () => {
    expect(commentShownToSubject({ moderationStatus: 'APPROVED', comment: 'Ótimo' })).toEqual({
      comment: 'Ótimo',
      commentHidden: false,
    })
    expect(commentShownToSubject({ moderationStatus: 'COMMENT_HIDDEN', comment: 'Ruim' })).toEqual({
      comment: null,
      commentHidden: true,
    })
  })

  it('publishes a clean comment about an agency or a broker right away', () => {
    expect(newReviewModeration('AGENCY', 'Gostei muito.', now)).toEqual({
      commentVisibility: 'PUBLIC',
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: now,
    })
    expect(newReviewModeration('BROKER', null, now)).toEqual({
      commentVisibility: 'PUBLIC',
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: now,
    })
  })

  it('holds the whole review when the comment has personal data or a link', () => {
    expect(newReviewModeration('AGENCY', 'Me chama no 11 98888-7777 ou www.site.com', now)).toEqual(
      {
        commentVisibility: 'PUBLIC',
        contentFlags: ['PHONE', 'LINK'],
        moderationStatus: 'PENDING',
        receivedNoticeAt: null,
      },
    )
  })

  it('keeps maintenance reviews private and out of the filter', () => {
    expect(newReviewModeration('MAINTENANCE_PROVIDER', 'Liga 11 98888-7777', now)).toEqual({
      commentVisibility: 'TENANT_ONLY',
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: null,
    })
  })

  it('runs the filter again on edit, but never on an old private comment', () => {
    const fresh = storedReview({
      subject: { type: 'AGENCY', id: 'tenant-1' },
      commentVisibility: 'PUBLIC',
      moderationStatus: 'PENDING',
    })

    expect(editedReviewModeration(fresh, 'meu email é lia@mail.com', now)).toEqual({
      contentFlags: ['EMAIL'],
      moderationStatus: 'PENDING',
      receivedNoticeAt: null,
    })
    expect(editedReviewModeration(fresh, 'Tudo certo.', now)).toEqual({
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: now,
    })
    expect(
      editedReviewModeration(
        {
          ...fresh,
          subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
          commentVisibility: 'TENANT_ONLY',
        },
        'lia@mail.com',
        now,
      ),
    ).toEqual({ contentFlags: [], moderationStatus: 'APPROVED', receivedNoticeAt: null })
  })

  it('keeps the first notice moment when an approved review is held and approved again', () => {
    const noticedAt = new Date('2026-12-08T12:00:00.000Z')
    const approved = storedReview({
      subject: { type: 'BROKER', id: 'broker-1' },
      commentVisibility: 'PUBLIC',
      receivedNoticeAt: noticedAt,
    })

    const held = editedReviewModeration(approved, 'liga 11 98888-7777', now)
    expect(held).toEqual({
      contentFlags: ['PHONE'],
      moderationStatus: 'PENDING',
      receivedNoticeAt: noticedAt,
    })
    const heldReview = storedReview({ ...approved, ...held })
    expect(editedReviewModeration(heldReview, 'Tudo certo.', now)).toEqual({
      contentFlags: [],
      moderationStatus: 'APPROVED',
      receivedNoticeAt: noticedAt,
    })
  })

  it('locks the edit once the moderation decided or while a dispute is open', () => {
    const review = storedReview({ commentVisibility: 'PUBLIC' })

    expect(() =>
      editedReviewModeration(
        { ...review, moderatedAt: new Date('2026-12-12T12:00:00.000Z') },
        'Tudo certo.',
        now,
      ),
    ).toThrow(ReviewLockedByModerationError)
    expect(() =>
      editedReviewModeration({ ...review, openDispute: true }, 'Tudo certo.', now),
    ).toThrow(ReviewLockedByModerationError)
    expect(isLockedByModeration(review)).toBe(false)
    expect(isLockedByModeration({ ...review, openDispute: true })).toBe(true)
  })

  it('warns the subject only when an agency or broker review starts to count', () => {
    expect(receivedNoticeMoment('AGENCY', 'APPROVED', now)).toEqual(now)
    expect(receivedNoticeMoment('BROKER', 'COMMENT_HIDDEN', now)).toEqual(now)
    expect(receivedNoticeMoment('AGENCY', 'PENDING', now)).toBeNull()
    expect(receivedNoticeMoment('AGENCY', 'REMOVED', now)).toBeNull()
    expect(receivedNoticeMoment('MAINTENANCE_PROVIDER', 'APPROVED', now)).toBeNull()
  })

  it('shows the most restrictive status of the two visit reviews', () => {
    expect(combinedModerationStatus([])).toBeNull()
    expect(combinedModerationStatus(['APPROVED', 'APPROVED'])).toBe('APPROVED')
    expect(combinedModerationStatus(['APPROVED', 'PENDING'])).toBe('PENDING')
    expect(combinedModerationStatus(['COMMENT_HIDDEN', 'REMOVED'])).toBe('REMOVED')
  })
})
