export const REVIEW_MODERATOR_ROLES = ['ADMIN', 'ADMIN_AGENT'] as const

export type ReviewModeratorRole = (typeof REVIEW_MODERATOR_ROLES)[number]

export function isReviewModeratorRole(
  role: string | null | undefined,
): role is ReviewModeratorRole {
  return REVIEW_MODERATOR_ROLES.some((moderatorRole) => moderatorRole === role)
}
