const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1']
const TEMP_DATABASE_NAME = /^ketris_prepush_[0-9a-f]+$/

export function assertTemporaryDatabaseUrl(url: string | undefined): string {
  if (!url) throw new Error('DATABASE_URL is required to prepare the integration test database.')
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.')
  }
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ''))
  if (!LOCAL_HOSTS.includes(parsed.hostname) || !TEMP_DATABASE_NAME.test(name))
    throw new Error(
      'Integration global setup only runs on a local temporary database created by scripts/run-with-temp-db.mjs.',
    )
  return url
}
