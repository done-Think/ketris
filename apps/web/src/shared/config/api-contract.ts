export const API_CONTRACT_VERSION = '3'
export const API_CONTRACT_HEADER = 'X-Ketris-Api-Version'

const schedulerWorkerPaths: ReadonlySet<string> = new Set([
  '/api/internal/face_check/analysis',
  '/api/internal/face_check/cleanup',
  '/api/internal/face_check/invitations',
  '/api/internal/platform/billing',
])

export function requiresApiContract(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '')
  return !(
    path === '/api/docs' ||
    path.startsWith('/api/docs/') ||
    path === '/api/platform/system/health' ||
    // Bearer-authenticated workers called by GitHub Actions scripts, which are not API clients.
    // An exact list: a new route under the same prefix must opt in here on purpose.
    schedulerWorkerPaths.has(path) ||
    path === '/api/cron/instagram' ||
    path === '/api/platform/webhooks/asaas' ||
    /^\/api\/auth\/(csrf|providers|session|signin|signout|callback|error|verify-request)(\/|$)/.test(
      path,
    ) ||
    /^\/api\/(auth|maintenance|marketplace|properties)\/media\//.test(path) ||
    // Meta and the browser returning from Meta call these without the app's HTTP client.
    /^\/api\/instagram\/(oauth\/callback|deauthorize|data-deletion|deletion-status)$/.test(path) ||
    path.startsWith('/api/instagram/media/')
  )
}
