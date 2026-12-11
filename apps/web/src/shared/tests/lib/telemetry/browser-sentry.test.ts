import { beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.doMock('@sentry/nextjs', () => ({ captureMessage: vi.fn() }))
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

  it('recovers from an import failure without losing queued calls or duplicating setup', async () => {
    vi.doMock('@sentry/nextjs', () => {
      throw new Error('Chunk load failed')
    })
    const { currentSentry, startSentry, withSentry } =
      await import('@shared/lib/telemetry/browser-sentry')
    const task = vi.fn()
    const setup = vi.fn()
    withSentry(task)
    await expect(startSentry(setup)).rejects.toThrow()
    expect(currentSentry()).toBeUndefined()
    expect(setup).not.toHaveBeenCalled()
    expect(task).not.toHaveBeenCalled()

    vi.doMock('@sentry/nextjs', () => ({ captureMessage: vi.fn() }))
    await Promise.all([startSentry(setup), startSentry(setup)])
    expect(currentSentry()).toBeDefined()
    expect(setup).toHaveBeenCalledOnce()
    expect(task).toHaveBeenCalledOnce()
    expect(setup.mock.invocationCallOrder[0]).toBeLessThan(task.mock.invocationCallOrder[0])
  })

  it('preserves queued calls when setup fails and runs them after recovery', async () => {
    const { currentSentry, startSentry, withSentry } =
      await import('@shared/lib/telemetry/browser-sentry')
    const calls: string[] = []
    const setup = vi.fn().mockImplementationOnce(() => {
      throw new Error('Initialization failed')
    })
    withSentry(() => calls.push('first'))
    withSentry(() => calls.push('second'))
    await expect(startSentry(setup)).rejects.toThrow('Initialization failed')
    expect(currentSentry()).toBeUndefined()
    expect(calls).toEqual([])

    await startSentry(setup)
    expect(currentSentry()).toBeDefined()
    expect(calls).toEqual(['first', 'second'])
  })

  it('reports a failing queued call and still runs the calls after it', async () => {
    const captureException = vi.fn()
    vi.doMock('@sentry/nextjs', () => ({ captureMessage: vi.fn(), captureException }))
    const { currentSentry, startSentry, withSentry } =
      await import('@shared/lib/telemetry/browser-sentry')
    const calls: string[] = []
    const error = new Error('Queued call failed')
    const setup = vi.fn()
    withSentry(() => calls.push('first'))
    withSentry(() => {
      throw error
    })
    withSentry(() => calls.push('third'))
    await startSentry(setup)
    expect(calls).toEqual(['first', 'third'])
    expect(captureException).toHaveBeenCalledWith(error)
    expect(currentSentry()).toBeDefined()
    await startSentry(setup)
    expect(setup).toHaveBeenCalledOnce()
  })
})
