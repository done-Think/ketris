import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import pg from 'pg'
import {
  startContenders,
  startHostMonitor,
  summarizeProbe,
} from './database-resilience-diagnostics.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = path.join(root, 'apps/web')
const next = path.join(root, 'node_modules/next/dist/bin/next')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function freePort() {
  const server = net.createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function run(entry, args, env) {
  const child = spawn(process.execPath, [entry, ...args], {
    cwd: app,
    env,
    stdio: 'inherit',
    windowsHide: true,
    timeout: 600_000,
  })
  const [code] = await once(child, 'exit')
  assert.equal(code, 0, `Production review failed: ${path.basename(entry)}`)
}

async function start(env) {
  let log = ''
  const telemetry = []
  const probe = env.DATABASE_REVIEW_POOL_PROBE === '1'
  const child = spawn(
    process.execPath,
    [
      ...(probe
        ? ['--import', pathToFileURL(path.join(root, 'scripts/database-resilience-probe.mjs')).href]
        : []),
      next,
      'start',
      '--hostname',
      'localhost',
      '--port',
      env.PORT,
    ],
    {
      cwd: app,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    },
  )
  child.on('error', (error) => {
    log += error.message
  })
  const collect = (chunk) => {
    log = (log + chunk.toString()).slice(-4_000_000)
  }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  child.on('message', (message) => {
    if (message?.type === 'database-review-probe') telemetry.push(message)
  })
  const flush = async () => {
    if (!probe) return
    const token = String(performance.now())
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        child.off('message', receive)
        reject(new Error('Pool probe flush timed out.'))
      }, 5_000)
      function receive(message) {
        if (message?.type !== 'database-review-probe' || message.token !== token) return
        clearTimeout(timer)
        child.off('message', receive)
        resolve()
      }
      child.on('message', receive)
      child.send({ type: 'database-review-flush', token })
    })
  }
  const closed = once(child, 'exit')
  const stop = async () => {
    if (child.exitCode === null) child.kill()
    await Promise.race([
      closed,
      sleep(5_000).then(() => {
        if (child.exitCode === null) child.kill('SIGKILL')
      }),
    ])
    await closed
  }
  try {
    for (let attempt = 0; attempt < 180; attempt++) {
      if (/Ready in/.test(log)) return { stop, log: () => log, telemetry, flush, probe }
      if (child.exitCode !== null) throw new Error(`Production server exited: ${log}`)
      await sleep(500)
    }
    throw new Error(`Production server did not become ready: ${log}`)
  } catch (error) {
    await stop()
    throw error
  }
}

async function burst(database, baseUrl, label, target, diagnostics, verify = true) {
  const from = Date.now()
  let peakData = 0
  let peakCounter = 0
  let peakCombined = 0
  let peakActive = 0
  let peakLocks = 0
  let peakQueryAgeMs = 0
  let monitoring = false
  let monitorError
  let observation = Promise.resolve()
  const sample = async () => {
    const {
      rows: [row],
    } = await database.query(`SELECT
      count(*) FILTER (WHERE application_name = 'ketris-web')::int AS data,
      count(*) FILTER (WHERE application_name = 'ketris-rate-limit')::int AS counter,
      count(*) FILTER (WHERE state = 'active')::int AS active,
      count(*) FILTER (WHERE wait_event_type = 'Lock')::int AS locks,
      COALESCE(max(EXTRACT(EPOCH FROM clock_timestamp() - query_start) * 1000) FILTER (WHERE state = 'active'), 0)::float AS age
      FROM pg_stat_activity WHERE datname = current_database()
      AND application_name IN ('ketris-web', 'ketris-rate-limit')`)
    peakData = Math.max(peakData, row.data)
    peakCounter = Math.max(peakCounter, row.counter)
    peakCombined = Math.max(peakCombined, row.data + row.counter)
    peakActive = Math.max(peakActive, row.active)
    peakLocks = Math.max(peakLocks, row.locks)
    peakQueryAgeMs = Math.max(peakQueryAgeMs, row.age)
  }
  const timer = setInterval(() => {
    if (monitoring) return
    monitoring = true
    observation = sample()
      .catch((error) => {
        monitorError = error
      })
      .finally(() => {
        monitoring = false
      })
  }, 5)
  let responses
  try {
    responses = await Promise.all(
      Array.from({ length: 100 }, async (_, index) => {
        const started = performance.now()
        const { pathname, expected } = target(index)
        try {
          const response = await fetch(baseUrl + pathname, {
            headers: { 'X-Ketris-Api-Version': '3', 'Accept-Language': 'pt-BR' },
            redirect: 'error',
            signal: AbortSignal.timeout(30_000),
          })
          const body = await response.text()
          return {
            status: response.status,
            fallback: response.headers.get('X-RateLimit-Mode'),
            valid: body.includes(expected),
            ms: performance.now() - started,
          }
        } catch (error) {
          return {
            status: 0,
            fallback: null,
            valid: false,
            ms: performance.now() - started,
            error: error.cause?.code ?? error.name,
          }
        }
      }),
    )
  } finally {
    clearInterval(timer)
    await observation
    await sample()
  }
  if (monitorError) throw monitorError
  if (diagnostics?.server.probe) await diagnostics.server.flush()
  const to = Date.now()
  const durations = responses.map(({ ms }) => ms).sort((a, b) => a - b)
  const result = {
    label,
    requests: responses.length,
    statuses: responses.reduce(
      (counts, { status }) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }),
      {},
    ),
    fallback: responses.filter(({ fallback }) => fallback).length,
    invalidBodies: responses.filter(({ valid }) => !valid).length,
    peakData,
    peakCounter,
    peakCombined,
    p95Ms: Math.round(durations[94]),
    peakActive,
    peakLocks,
    peakQueryAgeMs: Math.round(peakQueryAgeMs),
    ...(diagnostics
      ? {
          host: diagnostics.host.summary(from, to),
          ...(diagnostics.server.probe
            ? { probe: summarizeProbe(diagnostics.server.telemetry, from, to) }
            : {}),
        }
      : {}),
  }
  result.passed =
    result.statuses[200] === 100 &&
    result.fallback === 0 &&
    result.invalidBodies === 0 &&
    peakData > 0 &&
    peakData <= 3 &&
    peakCounter <= 1 &&
    peakCombined <= 4
  console.log(JSON.stringify(result))
  if (!verify) return result
  assert.deepEqual(result.statuses, { 200: 100 }, `${label}: every request must succeed`)
  assert.equal(result.fallback, 0, `${label}: healthy database must not trigger fallback`)
  assert.equal(result.invalidBodies, 0, `${label}: response must contain database data`)
  assert(peakData > 0 && peakData <= 3, `${label}: data pool exceeds budget: ${peakData}`)
  assert(
    peakCounter <= 1 && peakCombined <= 4,
    `${label}: combined pools exceed budget: ${peakCombined}`,
  )
  return result
}

export async function reviewProduction(
  databaseUrl,
  environment,
  { compareContention = false } = {},
) {
  const url = new URL(databaseUrl)
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  assert.match(url.pathname, /^\/ketris_db_review_[a-f0-9]{12}$/)
  const port = await freePort()
  const baseUrl = `http://localhost:${port}`
  const env = {
    ...environment,
    DATABASE_REVIEW_ISOLATED: '1',
    DATABASE_REVIEW_POOL_PROBE: compareContention ? '1' : '',
    NODE_ENV: 'production',
    PORT: String(port),
    DATABASE_URL: databaseUrl,
    NEXTAUTH_URL: baseUrl,
    NEXT_PUBLIC_APP_URL: baseUrl,
    NEXT_PUBLIC_API_URL: '',
    NEXT_PUBLIC_ENV: 'test',
    API_RATE_LIMIT_MAX: '10000',
    GEOCODING_SEARCH_URL: '',
    NEXT_PUBLIC_MAP_STYLE_URL: '',
    SENTRY_DSN: '',
    NEXT_PUBLIC_SENTRY_DSN: '',
    SENTRY_AUTH_TOKEN: '',
    SENTRY_API_TOKEN: '',
    AWS_ACCESS_KEY_ID: '',
    AWS_SECRET_ACCESS_KEY: '',
    AWS_SESSION_TOKEN: '',
    AWS_PROFILE: '',
    AWS_EC2_METADATA_DISABLED: 'true',
    S3_BUCKET_NAME: '',
    SES_FROM_EMAIL: '',
    INSTAGRAM_ENABLED: 'false',
    FACE_CHECK_ENGINE_URL: '',
    NEXT_TELEMETRY_DISABLED: '1',
    KETRIS_BUILD_WORKERS: '1',
    KETRIS_BUILD_LOW_MEMORY: '1',
    NODE_OPTIONS: '--max-old-space-size=4096',
  }
  const database = new pg.Client({
    connectionString: databaseUrl,
    application_name: 'ketris-review-monitor',
  })
  await database.connect()
  const report = { generatedAt: new Date().toISOString(), rounds: [] }
  const host = startHostMonitor()
  report.machine = host.machine
  let server
  try {
    report.maxConnections = (await database.query('SHOW max_connections')).rows[0].max_connections
    console.log('Building the real Next.js production application for the disposable database.')
    await run(path.join(root, 'scripts/prepare-face-check-assets.mjs'), [], env)
    await run(path.join(root, 'node_modules/prisma/build/index.js'), ['generate'], env)
    await run(next, ['build', '--turbopack'], env)
    await database.query('TRUNCATE auth_rate_limit_buckets')
    server = await start(env)
    const property = (index) => ({
      pathname: `/pt/imoveis/review-property-${9901 + index}`,
      expected: `Property needle-${9901 + index}`,
    })
    const stats = () => ({
      pathname: '/api/marketplace/stats',
      expected: '"publishedProperties":10000',
    })
    for (let round = 1; round <= 3; round++) {
      report.rounds.push(await burst(database, baseUrl, `SSR ${round}`, property, { server, host }))
    }
    report.rounds.push(await burst(database, baseUrl, 'API', stats, { server, host }))
    report.rounds.push(
      await burst(
        database,
        baseUrl,
        'SSR + API',
        (index) => (index % 2 ? stats() : property(index)),
        { server, host },
      ),
    )
    if (compareContention) {
      const baseline = report.rounds.at(-1)
      assert(
        baseline.probe.pools['ketris-web'].acquire.count > 0,
        'The data pool probe did not observe acquisitions.',
      )
      const contenders = await startContenders(env)
      report.contention = { activeBefore: contenders.active() }
      try {
        report.contention.round = await burst(
          database,
          baseUrl,
          'SSR + API with typecheck and unit tests',
          (index) => (index % 2 ? stats() : property(index)),
          { server, host },
          false,
        )
        report.contention.activeAfter = contenders.active()
      } finally {
        report.contention.workloadResult = await contenders.stop()
      }
    }
    assert(
      !/too many clients|timeout exceeded when trying to connect|P2024|P2028/i.test(server.log()),
      server.log(),
    )

    await database.query('BEGIN')
    try {
      await database.query('LOCK TABLE auth_rate_limit_buckets IN ACCESS EXCLUSIVE MODE')
      const read = await fetch(baseUrl + '/api/marketplace/stats', {
        headers: { 'X-Ketris-Api-Version': '3' },
        signal: AbortSignal.timeout(5_000),
      })
      assert.equal(read.status, 200)
      assert.equal(read.headers.get('X-RateLimit-Mode'), 'local-fallback')
      assert.equal((await read.json()).publishedProperties, 10000)
      for (const pathname of [
        '/api/auth/login',
        '/api/marketplace/properties/p/inquiries',
        '/api/crm/leads',
      ]) {
        const response = await fetch(baseUrl + pathname, {
          method: 'POST',
          signal: AbortSignal.timeout(5_000),
        })
        assert.equal(response.status, 503, `${pathname}: sensitive operations must fail closed`)
        await response.text()
      }
      report.outage = 'read 200 with fallback; login, inquiry and write 503'
    } finally {
      await database.query('ROLLBACK')
    }
    await server.stop()
    server = undefined
    await database.query('TRUNCATE auth_rate_limit_buckets')
    server = await start({ ...env, API_RATE_LIMIT_MAX: '2' })
    const statuses = await Promise.all(
      Array.from({ length: 100 }, async () => {
        const response = await fetch(baseUrl + '/api/marketplace/stats', {
          headers: { 'X-Ketris-Api-Version': '3' },
          signal: AbortSignal.timeout(30_000),
        })
        assert.equal(response.headers.get('X-RateLimit-Mode'), null)
        await response.text()
        return response.status
      }),
    )
    assert.equal(statuses.filter((status) => status === 200).length, 2)
    assert.equal(statuses.filter((status) => status === 429).length, 98)
    report.quota = { success: 2, limited: 98, fallback: 0 }
    console.log(JSON.stringify({ outage: report.outage, quota: report.quota }))
    if (compareContention)
      assert(
        report.contention.round.passed,
        'The contention comparison failed; inspect its saved diagnostics.',
      )
    report.completed = true
  } catch (error) {
    report.failure = error.message.slice(0, 1000)
    throw error
  } finally {
    if (server) await server.stop()
    await host.stop()
    await database.end()
    await mkdir(path.join(root, '.local'), { recursive: true })
    await writeFile(
      path.join(
        root,
        '.local',
        compareContention
          ? 'database-resilience-contention.json'
          : 'database-resilience-production.json',
      ),
      JSON.stringify(report, null, 2) + '\n',
    )
  }
}
