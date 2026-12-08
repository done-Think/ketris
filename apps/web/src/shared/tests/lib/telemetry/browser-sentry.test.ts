import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@sentry/nextjs', () => ({ captureMessage: vi.fn() }))

beforeEach(() => {
  vi.resetModules()
})

describe('browser Sentry loader', () => {
  it('queues calls until the SDK starts and then runs them in order', async () => {
    const { currentSentry, startSentry, withSentry } =
      await import('@shared/lib/telemetry/browser-sentry')
    const calls: string[] = []
    withSentry(() => calls.push('first'))
    withSentry(() => calls.push('second'))
    expect(calls).toEqual([])
    expect(currentSentry()).toBeUndefined()
    await startSentry(() => calls.push('setup'))
    expect(calls).toEqual(['setup', 'first', 'second'])
    expect(currentSentry()).toBeDefined()
    withSentry(() => calls.push('after start'))
    expect(calls.at(-1)).toBe('after start')
  })

  it('keeps a bounded queue while the SDK has not started', async () => {
    const { startSentry, withSentry } = await import('@shared/lib/telemetry/browser-sentry')
    const task = vi.fn()
    for (let index = 0; index < 150; index++) withSentry(task)
    await startSentry(() => undefined)
    expect(task).toHaveBeenCalledTimes(100)
  })

  it('starts the SDK once when called again', async () => {
    const { startSentry } = await import('@shared/lib/telemetry/browser-sentry')
    const setup = vi.fn()
    await Promise.all([startSentry(setup), startSentry(setup)])
    expect(setup).toHaveBeenCalledTimes(1)
  })
})
