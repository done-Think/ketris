export function isLocalDashboardPreview(host: string | null) {
  return process.env.NODE_ENV === 'development' && /^localhost(?::\d+)?$/.test(host ?? '')
}
