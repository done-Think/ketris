import type { SentrySdk, SentryTask } from '@shared/types/browser-sentry'

const maxPendingTasks = 100
const pendingTasks: SentryTask[] = []
let sdk: SentrySdk | undefined
let starting: Promise<void> | undefined

export function currentSentry() {
  return sdk
}

export function withSentry(task: SentryTask) {
  if (sdk) {
    task(sdk)
    return
  }
  if (typeof window === 'undefined') {
    void import('@sentry/nextjs').then(task)
    return
  }
  if (pendingTasks.length < maxPendingTasks) pendingTasks.push(task)
}

function runPendingTask(sentry: SentrySdk, task: SentryTask) {
  try {
    task(sentry)
  } catch (error) {
    sentry.captureException(error)
  }
}

export function startSentry(setup: SentryTask) {
  starting ??= import('@sentry/nextjs')
    .then((sentry) => {
      setup(sentry)
      sdk = sentry
      for (const task of pendingTasks.splice(0)) runPendingTask(sentry, task)
    })
    .catch((error: unknown) => {
      starting = undefined
      throw error
    })
  return starting
}
