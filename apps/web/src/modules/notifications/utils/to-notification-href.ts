import type { DashboardNotificationHref } from '@shared/types/dashboard-notification'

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
  return undefined
}
