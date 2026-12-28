const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1']

export const DISPOSABLE_DATABASE_FLAG = 'KETRIS_DISPOSABLE_TEST_DB'

export function assertTemporaryDatabaseUrl(
  url: string | undefined,
  env: Record<string, string | undefined> = process.env,
): string {
  if (!url) throw new Error('DATABASE_URL is required to prepare the integration test database.')
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.')
  }
  if (!LOCAL_HOSTS.includes(parsed.hostname))
    throw new Error('Integration global setup only runs on a local PostgreSQL server.')
  if (env[DISPOSABLE_DATABASE_FLAG] !== '1')
    throw new Error(
      `Integration global setup changes the database schema. Set ${DISPOSABLE_DATABASE_FLAG}=1 only for a disposable database (scripts/run-with-temp-db.mjs, scripts/test-face-check-integration.mjs and CI do this).`,
    )
  return url
}
