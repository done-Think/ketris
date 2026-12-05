import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = path.join(root, 'apps/web')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function cpuTimes() {
  return os.cpus().reduce(
    (sum, { times }) => ({
      idle: sum.idle + times.idle,
      total: sum.total + Object.values(times).reduce((a, b) => a + b, 0),
    }),
    { idle: 0, total: 0 },
  )
}

export function startHostMonitor() {
  const samples = []
  const windows = []
  const errors = []
  let previous = cpuTimes()
  const timer = setInterval(() => {
    const current = cpuTimes()
    samples.push({
      at: Date.now(),
      availableMiB: os.freemem() / 1024 ** 2,
      cpuPercent:
        100 * (1 - (current.idle - previous.idle) / Math.max(current.total - previous.total, 1)),
    })
    previous = current
  }, 250)
  let child
  if (process.platform === 'win32') {
    child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        path.join(root, 'scripts/database-resilience-resources.ps1'),
      ],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    let buffer = ''
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString()
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop()
      for (const line of lines) {
        try {
          windows.push(JSON.parse(line))
        } catch {
          errors.push('Invalid Windows resource sample.')
        }
      }
    })
    child.stderr.on('data', (chunk) => errors.push(chunk.toString()))
    child.on('error', (error) => errors.push(error.message))
  }
  return {
    machine: { logicalCpus: os.cpus().length, totalMiB: Math.round(os.totalmem() / 1024 ** 2) },
    summary(from, to) {
      const relevant = samples.filter((sample) => sample.at >= from && sample.at <= to)
      const disk = windows.filter((sample) => sample.at >= from && sample.at <= to)
      return {
        samples: relevant.length,
        windowsSamples: disk.length,
        cpuPeakPercent: Math.round(Math.max(0, ...relevant.map((sample) => sample.cpuPercent))),
        cpuMeanPercent: Math.round(
          relevant.reduce((sum, sample) => sum + sample.cpuPercent, 0) /
            Math.max(relevant.length, 1),
        ),
        availableMinMiB: relevant.length
          ? Math.round(Math.min(...relevant.map((sample) => sample.availableMiB)))
          : null,
        pagesPerSecondPeak: disk.length
          ? Math.max(...disk.map((sample) => sample.pagesPerSecond))
          : null,
        diskBusyPeakPercent: disk.length
          ? Math.max(...disk.map((sample) => sample.diskBusyPercent))
          : null,
        diskQueuePeak: disk.length ? Math.max(...disk.map((sample) => sample.diskQueue)) : null,
        errors,
      }
    },
    async stop() {
      clearInterval(timer)
      if (child && child.exitCode === null && !child.killed) {
        await new Promise((resolve) => {
          child.once('exit', resolve)
          child.kill()
        })
      }
    },
  }
}

function durationSummary(samples) {
  const values = samples.map((sample) => sample.ms).sort((a, b) => a - b)
  return {
    count: values.length,
    failed: samples.filter((sample) => sample.failed).length,
    p95Ms: values.length
      ? Math.round(values[Math.ceil(values.length * 0.95) - 1] * 100) / 100
      : null,
    maxMs: values.length ? Math.round(values.at(-1) * 100) / 100 : null,
  }
}

export function summarizeProbe(messages, from, to) {
  const samples = messages
    .flatMap((message) => message.samples)
    .filter((sample) => sample.at >= from && sample.at <= to)
  const resources = messages
    .filter((message) => message.at >= from && message.at <= to)
    .map((message) => message.resource)
  return {
    pools: Object.fromEntries(
      ['ketris-web', 'ketris-rate-limit'].map((pool) => {
        const selected = samples.filter((sample) => sample.pool === pool)
        return [
          pool,
          {
            acquire: durationSummary(selected.filter((sample) => sample.kind === 'acquire')),
            hold: durationSummary(selected.filter((sample) => sample.kind === 'hold')),
            query: durationSummary(selected.filter((sample) => sample.kind === 'query')),
            peakWaiting: Math.max(0, ...selected.map((sample) => sample.waiting)),
          },
        ]
      }),
    ),
    node: {
      samples: resources.length,
      cpuCorePeakPercent: Math.round(
        Math.max(0, ...resources.map((sample) => sample.cpuCorePercent)),
      ),
      rssPeakMiB: Math.round(Math.max(0, ...resources.map((sample) => sample.rssMiB))),
      eventLoopMaxMs: Math.round(Math.max(0, ...resources.map((sample) => sample.eventLoopMaxMs))),
    },
  }
}

export async function startContenders(environment) {
  if (os.freemem() < 2 * 1024 ** 3)
    throw new Error('At least 2 GiB available memory is required before starting the comparison.')
  const env = { ...environment, NODE_ENV: 'test', NODE_OPTIONS: '--max-old-space-size=1536' }
  const workloads = [
    ['typecheck', 'node_modules/typescript/bin/tsc', ['--noEmit', '--incremental', 'false']],
    [
      'unit',
      'node_modules/vitest/vitest.mjs',
      [
        'run',
        '--minWorkers=1',
        '--maxWorkers=2',
        'src/server/contracts/tests',
        'src/modules/contracts/tests',
        'src/server/security/tests',
      ],
    ],
  ].map(([label, entry, args]) => {
    const record = {
      label,
      startedAt: Date.now(),
      endedAt: null,
      exitCode: null,
      stoppedByReview: false,
      tail: '',
    }
    const child = spawn(process.execPath, [path.join(root, entry), ...args], {
      cwd: app,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const collect = (chunk) => {
      record.tail = (record.tail + chunk.toString()).slice(-2000)
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.on('error', (error) => {
      record.tail += error.message
    })
    const closed = new Promise((resolve) =>
      child.once('close', (code) => {
        record.endedAt = Date.now()
        record.exitCode = code
        resolve()
      }),
    )
    return { child, record, closed }
  })
  let lowMemory = false
  const guard = setInterval(() => {
    if (os.freemem() >= 512 * 1024 ** 2) return
    lowMemory = true
    for (const { child, record } of workloads) {
      if (record.endedAt === null) {
        record.stoppedByReview = true
        child.kill()
      }
    }
  }, 250)
  await sleep(1_000)
  return {
    active: () =>
      workloads.filter(({ record }) => record.endedAt === null).map(({ record }) => record.label),
    async stop() {
      clearInterval(guard)
      for (const { child, record } of workloads) {
        if (record.endedAt === null) {
          record.stoppedByReview = true
          child.kill()
        }
      }
      await Promise.all(workloads.map((workload) => workload.closed))
      return {
        lowMemoryGuardTriggered: lowMemory,
        workloads: workloads.map(({ record }) => record),
      }
    },
  }
}
