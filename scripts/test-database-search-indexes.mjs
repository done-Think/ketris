import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const server = new URL(
  process.env.DATABASE_REVIEW_SERVER_URL ?? 'postgresql://ketris:ketris@127.0.0.1:55532/postgres',
)
if (!['localhost', '127.0.0.1', '[::1]'].includes(server.hostname)) {
  throw new Error('Database review only accepts a local disposable PostgreSQL server.')
}
const name = `ketris_db_review_${randomBytes(6).toString('hex')}`
const connection = new URL(server)
connection.pathname = `/${name}`
const environment = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: connection.href,
  DATABASE_SEARCH_REVIEW_ISOLATED: '1',
  AUTH_TOKEN_SECRET: 'database-review-only',
  PLATFORM_TOKEN_SECRET: 'database-review-platform-only',
  NEXTAUTH_SECRET: 'database-review-session-only',
  CONTRACTS_DATA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
}
const admin = new pg.Client({ connectionString: server.href })
await admin.connect()
let created = false
function run(entry, args) {
  const quiet = entry.includes('prisma/')
  const result = spawnSync(process.execPath, [path.join(root, entry), ...args], {
    cwd: path.join(root, 'apps/web'),
    env: environment,
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
    timeout: 600_000,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    if (quiet) process.stderr.write(result.stdout + result.stderr)
    throw new Error(`Database review failed: ${entry}`)
  }
  if (quiet) console.log('Migration chain applied successfully to the disposable local database.')
}
try {
  await admin.query(`CREATE DATABASE "${name}"`)
  created = true
  run('node_modules/prisma/build/index.js', ['migrate', 'deploy'])
  run('node_modules/vitest/vitest.mjs', [
    'run',
    '--config',
    'vitest.integration.config.mts',
    '--minWorkers=1',
    '--maxWorkers=1',
    'src/server/db/tests/database-search-indexes.integration.test.ts',
    'src/app/api/contracts/tests/listing/route.integration.test.ts',
    'src/app/api/financial/tests/charges/route.integration.test.ts',
    'src/app/api/agenda/tests/team-events/route.integration.test.ts',
    'src/app/api/agenda/tests/events/route.integration.test.ts',
    'src/app/api/team/tests/share-portfolio.integration.test.ts',
  ])
} finally {
  if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`)
  await admin.end()
}
