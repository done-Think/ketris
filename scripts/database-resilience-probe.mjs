import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import pg from 'pg'

const database = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid/invalid')
if (
  process.env.DATABASE_REVIEW_ISOLATED !== '1' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
  !/^\/ketris_db_review_[a-f0-9]{12}$/.test(database.pathname) ||
  !process.send
)
  throw new Error('The pool probe only runs in the disposable review process with IPC.')

const samples = []
const clients = new WeakSet()
const connect = pg.Pool.prototype.connect
const loop = monitorEventLoopDelay({ resolution: 20 })
loop.enable()
let cpu = process.cpuUsage()
let observedAt = performance.now()

function record(pool, kind, started, failed = false) {
  samples.push({
    at: Date.now(),
    pool: pool.options.application_name,
    kind,
    ms: performance.now() - started,
    failed,
    waiting: pool.waitingCount,
    total: pool.totalCount,
    idle: pool.idleCount,
  })
}

function observeQueries(pool, client) {
  if (clients.has(client)) return
  clients.add(client)
  const query = client.query
  client.query = function (...args) {
    const started = performance.now()
    let finished = false
    const finish = (failed) => {
      if (finished) return
      finished = true
      record(pool, 'query', started, failed)
    }
    const callback = args.at(-1)
    if (typeof callback === 'function') {
      args[args.length - 1] = function (error, ...result) {
        finish(Boolean(error))
        return callback.call(this, error, ...result)
      }
    }
    try {
      const result = query.apply(this, args)
      if (typeof callback === 'function') return result
      if (result?.then)
        return result.then(
          (value) => {
            finish(false)
            return value
          },
          (error) => {
            finish(true)
            throw error
          },
        )
      result?.once('end', () => finish(false))
      result?.once('error', () => finish(true))
      return result
    } catch (error) {
      finish(true)
      throw error
    }
  }
}

pg.Pool.prototype.connect = function (callback) {
  if (!['ketris-web', 'ketris-rate-limit'].includes(this.options.application_name))
    return connect.call(this, callback)
  const started = performance.now()
  const complete = (done) => (error, client, release) => {
    record(this, 'acquire', started, Boolean(error))
    if (error) return done(error)
    observeQueries(this, client)
    const acquired = performance.now()
    const originalRelease = client.release
    let released = false
    client.release = (...args) => {
      if (!released) {
        record(this, 'hold', acquired)
        released = true
      }
      return originalRelease.apply(client, args)
    }
    return done(null, client, client.release)
  }
  if (typeof callback === 'function') return connect.call(this, complete(callback))
  return new Promise((resolve, reject) => {
    connect.call(
      this,
      complete((error, client) => (error ? reject(error) : resolve(client))),
    )
  })
}

function flush(token) {
  const now = performance.now()
  const usage = process.cpuUsage(cpu)
  cpu = process.cpuUsage()
  const memory = process.memoryUsage()
  const message = {
    type: 'database-review-probe',
    token,
    at: Date.now(),
    samples: samples.splice(0),
    resource: {
      cpuCorePercent: (usage.user + usage.system) / ((now - observedAt) * 10),
      rssMiB: memory.rss / 1024 ** 2,
      eventLoopP95Ms: loop.percentile(95) / 1_000_000,
      eventLoopMaxMs: loop.max / 1_000_000,
    },
  }
  observedAt = now
  loop.reset()
  if (process.connected) process.send(message)
}

process.on('message', (message) => {
  if (message?.type === 'database-review-flush') flush(message.token)
})
setInterval(() => flush(), 500).unref()
