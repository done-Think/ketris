import {
  RECEIVED_REVIEW_FILTERS,
  RECEIVED_REVIEWS_FILTER_PARAM,
} from '@shared/contracts/reviews/review-moderation'
import type { DashboardNotificationHref } from '@shared/types/dashboard-notification'

function receivedReviewsQuery(url: URL) {
  const value = url.searchParams.get(RECEIVED_REVIEWS_FILTER_PARAM)
  const filter = RECEIVED_REVIEW_FILTERS.find((option) => option !== 'all' && option === value)
  return filter ? { query: { reviews: filter } } : {}
}

/** Turns the locale-free path stored with a notice into the typed link the router accepts. */
export function toNotificationHref(href: string | null): DashboardNotificationHref | undefined {
  if (!href) return undefined
  const url = new URL(href, 'https://ketris.invalid')
  const contract = /^\/dashboard\/contracts\/([^/]+)$/.exec(url.pathname)
  if (contract) {
    return {
      pathname: '/dashboard/contracts/[id]',
      params: { id: decodeURIComponent(contract[1]) },
    }
  }
  if (url.pathname === '/dashboard/proposals') {
    const proposalId = url.searchParams.get('proposalId')
    return { pathname: '/dashboard/proposals', ...(proposalId ? { query: { proposalId } } : {}) }
  }
  if (url.pathname === '/dashboard/maintenance') return { pathname: '/dashboard/maintenance' }
  if (url.pathname === '/dashboard/public-profile')
    return { pathname: '/dashboard/public-profile', ...receivedReviewsQuery(url) }
  if (url.pathname === '/dashboard/public-profile/agency')
    return { pathname: '/dashboard/public-profile/agency', ...receivedReviewsQuery(url) }
  return undefined
}
