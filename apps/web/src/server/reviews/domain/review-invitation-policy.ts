import { isAgencyStaff } from '@server/auth/domain/roles'
import { VISIT_REVIEW_CONTACT_COOLDOWN_DAYS } from '@shared/contracts/reviews/visit-review'
import { digitsOnly } from '@shared/lib/utils/digits'

import type {
  ReviewInvitationAccount,
  ReviewInvitationRecord,
  ReviewInvitationState,
} from '../types/review-invitation'
import { reviewDeadline, reviewEditDeadline } from './review-policy'

const DAY_MS = 24 * 60 * 60 * 1000

export function normalizeInvitationEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase() ?? ''
  return trimmed || null
}

export function invitationContactKey(email: string | null, phone: string): string | null {
  if (email) return `email:${email}`
  const digits = digitsOnly(phone)
  return digits ? `phone:${digits}` : null
}

export function isVisitTooOldToInvite(visitAt: Date, now: Date): boolean {
  return now >= reviewDeadline(visitAt)
}

export function invitationExpiry(issuedAt: Date): Date {
  return reviewDeadline(issuedAt)
}

export function contactCooldownStart(now: Date): Date {
  return new Date(now.getTime() - VISIT_REVIEW_CONTACT_COOLDOWN_DAYS * DAY_MS)
}

export function isSelfInvitation(account: ReviewInvitationAccount | null): boolean {
  return account !== null && isAgencyStaff(account.role)
}

export function invitationState(
  invitation: Pick<ReviewInvitationRecord, 'canceledAt' | 'expiresAt' | 'reviews'>,
  now: Date,
): ReviewInvitationState {
  if (invitation.canceledAt) return 'CLOSED'
  if (invitation.reviews.length > 0) return 'REVIEWED'
  return now < invitation.expiresAt ? 'OPEN' : 'CLOSED'
}

export function invitationEditDeadline(
  invitation: Pick<ReviewInvitationRecord, 'reviews'>,
): Date | null {
  if (invitation.reviews.length === 0) return null
  const firstCreatedAt = Math.min(...invitation.reviews.map(({ createdAt }) => createdAt.getTime()))
  return reviewEditDeadline(new Date(firstCreatedAt))
}

export function canEditInvitationReviews(
  invitation: Pick<ReviewInvitationRecord, 'canceledAt' | 'expiresAt' | 'reviews'>,
  now: Date,
): boolean {
  const deadline = invitationEditDeadline(invitation)
  return invitationState(invitation, now) === 'REVIEWED' && deadline !== null && now < deadline
}

export function maskEmail(email: string | null): string | null {
  if (!email) return null
  const [local = '', domain = ''] = email.split('@')
  return `${local.slice(0, 1)}•••@${domain}`
}
