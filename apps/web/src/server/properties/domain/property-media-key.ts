const mediaRoutePrefix = '/api/properties/media/'
const storedFilenamePattern = /^[a-zA-Z0-9._-]+$/

export function propertyMediaKeyFromUrl(source: string, tenantId: string, origin: string) {
  let url: URL
  let key: string
  try {
    url = new URL(source, origin)
    key = decodeURIComponent(url.pathname.slice(mediaRoutePrefix.length))
  } catch {
    return null
  }
  const tenantPrefix = `properties/${tenantId}/`
  const filename = key.slice(tenantPrefix.length)
  if (
    url.origin !== origin ||
    !url.pathname.startsWith(mediaRoutePrefix) ||
    !key.startsWith(tenantPrefix) ||
    filename === '.' ||
    filename === '..' ||
    !storedFilenamePattern.test(filename)
  )
    return null
  return key
}
