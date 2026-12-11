import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { installFaceCheckBrowserPrivacy } from '../face-check-browser-privacy'

const sdk = vi.hoisted(() => ({
  initialized: false,
  enabled: false,
  canEnable: true,
  constructed: false,
  replay: undefined as object | undefined,
  mode: undefined as 'session' | 'buffer' | undefined,
  controllers: [] as ReturnType<typeof installFaceCheckBrowserPrivacy>[],
  init: vi.fn(),
  addIntegration: vi.fn(),
  replayIntegration: vi.fn(),
  lazyLoadIntegration: vi.fn(),
  start: vi.fn(),
  startBuffering: vi.fn(),
  stop: vi.fn(),
  clearBreadcrumbs: vi.fn(),
  captureException: vi.fn(),
  addBreadcrumb: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
}))

vi.mock('@sentry/nextjs', () => ({
  init: sdk.init,
  isInitialized: () => sdk.initialized,
  isEnabled: () => sdk.enabled,
  getClient: () => ({ getIntegrationByName: () => sdk.replay }),
  addIntegration: sdk.addIntegration,
  replayIntegration: sdk.replayIntegration,
  lazyLoadIntegration: sdk.lazyLoadIntegration,
  getCurrentScope: () => ({ clearBreadcrumbs: sdk.clearBreadcrumbs }),
  getIsolationScope: () => ({ clearBreadcrumbs: sdk.clearBreadcrumbs }),
  captureException: sdk.captureException,
  addBreadcrumb: sdk.addBreadcrumb,
  captureRouterTransitionStart: sdk.captureRouterTransitionStart,
}))

vi.mock('@shared/lib/face-check-browser-privacy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../face-check-browser-privacy')>()
  return {
    ...actual,
    installFaceCheckBrowserPrivacy: (
      ...args: Parameters<typeof actual.installFaceCheckBrowserPrivacy>
    ) => {
      const controller = actual.installFaceCheckBrowserPrivacy(...args)
      sdk.controllers.push(controller)
      return controller
    },
  }
})

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
  sdk.initialized = false
  sdk.enabled = false
  sdk.canEnable = true
  sdk.constructed = false
  sdk.replay = undefined
  sdk.mode = undefined
  sdk.lazyLoadIntegration.mockReset().mockResolvedValue(sdk.replayIntegration)
  window.history.replaceState({}, '', '/pt/dashboard')
  sdk.init.mockImplementation((options) => {
    sdk.initialized = true
    sdk.enabled = !!options.dsn && sdk.canEnable
    // A disabled Sentry client does not register the supplied integrations.
    if (sdk.enabled)
      sdk.replay = options.integrations.find(
        (integration: { name: string }) => integration.name === 'Replay',
      )
  })
  sdk.replayIntegration.mockImplementation(() => {
    // The SDK rejects a second construction even if the first was never registered.
    if (sdk.constructed)
      throw new Error('Multiple Sentry Session Replay instances are not supported')
    sdk.constructed = true
    return {
      name: 'Replay',
      getRecordingMode: () => sdk.mode,
      stop: sdk.stop,
      start: sdk.start,
      startBuffering: sdk.startBuffering,
    }
  })
  sdk.addIntegration.mockImplementation((integration) => {
    if (sdk.enabled) {
      sdk.replay = integration
      sdk.mode = 'buffer'
    }
  })
  sdk.stop.mockImplementation(async () => {
    sdk.mode = undefined
  })
  sdk.start.mockImplementation(() => {
    sdk.mode = 'session'
  })
  sdk.startBuffering.mockImplementation(() => {
    sdk.mode = 'buffer'
  })
})

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 10))
  for (const controller of sdk.controllers.splice(0)) controller.stop()
  document.body.replaceChildren()
  window.history.replaceState({}, '', '/pt/dashboard')
  vi.unstubAllEnvs()
})

async function navigate(instrumentation: typeof import('@/instrumentation-client'), path: string) {
  instrumentation.onRouterTransitionStart(path, 'push')
  window.history.replaceState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
  await vi.waitFor(async () => {
    const { faceCheckBrowserPrivacyActive } = await import('../face-check-telemetry-privacy')
    expect(faceCheckBrowserPrivacyActive()).toBe(path.includes('face_check'))
  })
}

describe('browser telemetry Replay lifecycle', () => {
  it.each([false, true])(
    'does not construct Replay for a disabled SDK (DSN configured: %s)',
    async (hasDsn) => {
      if (hasDsn) vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
      sdk.canEnable = false
      const instrumentation = await import('@/instrumentation-client')
      expect(sdk.lazyLoadIntegration).not.toHaveBeenCalled()
      expect(sdk.replayIntegration).not.toHaveBeenCalled()
      for (let index = 0; index < 2; index++) {
        await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
        await navigate(instrumentation, '/pt/dashboard')
      }
      expect(sdk.replayIntegration).not.toHaveBeenCalled()
      expect(sdk.addIntegration).not.toHaveBeenCalled()
    },
  )

  it.each(['session', 'buffer', undefined] as const)(
    'reuses Replay and restores only the previous recording mode (%s)',
    async (mode) => {
      vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
      const instrumentation = await import('@/instrumentation-client')
      await vi.waitFor(() => expect(sdk.replay).toBeDefined())
      const replay = sdk.replay
      expect(replay).toBeDefined()
      expect(sdk.init.mock.invocationCallOrder[0]).toBeLessThan(
        sdk.replayIntegration.mock.invocationCallOrder[0],
      )
      sdk.mode = mode
      for (let index = 0; index < 2; index++) {
        await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
        expect(sdk.stop).toHaveBeenLastCalledWith({ flush: false })
        await navigate(instrumentation, '/pt/dashboard')
        expect(sdk.replay).toBe(replay)
      }
      expect(sdk.replayIntegration).toHaveBeenCalledTimes(1)
      expect(sdk.addIntegration).toHaveBeenCalledTimes(1)
      expect(sdk.start).toHaveBeenCalledTimes(mode === 'session' ? 2 : 0)
      expect(sdk.startBuffering).toHaveBeenCalledTimes(mode === 'buffer' ? 2 : 0)
    },
  )

  it('defers Replay on a private entry until both navigation and private content have left', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    window.history.replaceState({}, '', '/pt/dashboard/face_check/my-verifications')
    const privateContent = document.createElement('section')
    privateContent.dataset.faceCheckPrivate = 'true'
    document.body.append(privateContent)
    const instrumentation = await import('@/instrumentation-client')
    expect(sdk.replayIntegration).not.toHaveBeenCalled()
    instrumentation.onRouterTransitionStart('/pt/dashboard', 'push')
    window.history.replaceState({}, '', '/pt/dashboard')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await Promise.resolve()
    expect(sdk.replayIntegration).not.toHaveBeenCalled()
    privateContent.remove()
    await vi.waitFor(() => expect(sdk.replayIntegration).toHaveBeenCalledTimes(1))
    await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
    await navigate(instrumentation, '/pt/dashboard')
    expect(sdk.replayIntegration).toHaveBeenCalledTimes(1)
  })

  it('preserves the existing client and Replay if instrumentation is evaluated again', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    await import('@/instrumentation-client')
    await vi.waitFor(() => expect(sdk.replay).toBeDefined())
    const replay = sdk.replay
    vi.resetModules()
    const instrumentation = await import('@/instrumentation-client')
    await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
    await navigate(instrumentation, '/pt/dashboard')
    expect(sdk.init).toHaveBeenCalledTimes(1)
    expect(sdk.replayIntegration).toHaveBeenCalledTimes(1)
    expect(sdk.replay).toBe(replay)
  })

  it('shares an in-flight load and rechecks private navigation before constructing Replay', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    let finishLoad!: (factory: typeof sdk.replayIntegration) => void
    sdk.lazyLoadIntegration.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishLoad = resolve
        }),
    )
    const instrumentation = await import('@/instrumentation-client')
    await vi.waitFor(() => expect(sdk.lazyLoadIntegration).toHaveBeenCalledTimes(1))
    await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
    await navigate(instrumentation, '/pt/dashboard')
    expect(sdk.lazyLoadIntegration).toHaveBeenCalledTimes(1)
    await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
    finishLoad(sdk.replayIntegration)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(sdk.replayIntegration).not.toHaveBeenCalled()
    await navigate(instrumentation, '/pt/dashboard')
    await vi.waitFor(() => expect(sdk.replay).toBeDefined())
    expect(sdk.replayIntegration).toHaveBeenCalledTimes(1)
  })

  it('does not register Replay when private DOM appears while its script loads', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    let finishLoad!: (factory: typeof sdk.replayIntegration) => void
    sdk.lazyLoadIntegration.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishLoad = resolve
        }),
    )
    await import('@/instrumentation-client')
    await vi.waitFor(() => expect(sdk.lazyLoadIntegration).toHaveBeenCalledTimes(1))
    const privateContent = document.createElement('section')
    privateContent.dataset.faceCheckPrivate = 'true'
    document.body.append(privateContent)
    finishLoad(sdk.replayIntegration)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(sdk.replayIntegration).not.toHaveBeenCalled()
    privateContent.remove()
    await vi.waitFor(() => expect(sdk.replay).toBeDefined())
  })

  it('tolerates a script load failure and retries after leaving a private route', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    sdk.lazyLoadIntegration.mockRejectedValueOnce(new Error('Script blocked'))
    const instrumentation = await import('@/instrumentation-client')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(sdk.addIntegration).not.toHaveBeenCalled()
    await navigate(instrumentation, '/pt/dashboard/face_check/my-verifications')
    await navigate(instrumentation, '/pt/dashboard')
    await vi.waitFor(() => expect(sdk.replay).toBeDefined())
    expect(sdk.replayIntegration).toHaveBeenCalledTimes(1)
  })

  it('passes the page nonce to the lazy script loader and retains recording privacy options', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    const script = document.createElement('script')
    script.nonce = 'page-nonce'
    document.head.append(script)
    try {
      await import('@/instrumentation-client')
      await vi.waitFor(() => expect(sdk.replay).toBeDefined())
      expect(sdk.lazyLoadIntegration).toHaveBeenCalledWith('replayIntegration', 'page-nonce')
      expect(sdk.replayIntegration).toHaveBeenCalledWith(
        expect.objectContaining({
          maskAllText: true,
          maskAllInputs: true,
          blockAllMedia: true,
          networkDetailDenyUrls: [/face[_-]?check/i],
        }),
      )
    } finally {
      script.remove()
    }
  })
})

describe('deferred browser SDK start', () => {
  it('retries failed initialization and keeps early error handlers until recovery', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete')
    try {
      sdk.init.mockImplementationOnce(() => {
        throw new Error('Initialization failed')
      })
      await import('@/instrumentation-client')
      const { currentSentry, withSentry } = await import('@shared/lib/telemetry/browser-sentry')
      const task = vi.fn()
      withSentry(task)
      await vi.advanceTimersByTimeAsync(1)
      await vi.dynamicImportSettled()
      expect(sdk.init).toHaveBeenCalledOnce()
      expect(currentSentry()).toBeUndefined()
      expect(task).not.toHaveBeenCalled()

      const error = new Error('Error during recovery')
      const reason = new Error('Rejection during recovery')
      window.dispatchEvent(new ErrorEvent('error', { error }))
      window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))
      await vi.advanceTimersByTimeAsync(1000)
      await vi.dynamicImportSettled()
      expect(sdk.init).toHaveBeenCalledTimes(2)
      expect(currentSentry()).toBeDefined()
      expect(task).toHaveBeenCalledOnce()
      expect(sdk.captureException).toHaveBeenCalledWith(error, expect.anything())
      expect(sdk.captureException).toHaveBeenCalledWith(reason, expect.anything())

      const sdkHandler = (event: ErrorEvent) => event.preventDefault()
      window.addEventListener('error', sdkHandler)
      window.dispatchEvent(
        new ErrorEvent('error', { error: new Error('SDK owns this error'), cancelable: true }),
      )
      window.removeEventListener('error', sdkHandler)
      expect(sdk.captureException).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(sdk.init).toHaveBeenCalledTimes(2)
    } finally {
      readyState.mockRestore()
      vi.useRealTimers()
    }
  })

  it('stops automatic initialization after three failures without discarding the pending queue', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete')
    const listeners = vi.spyOn(window, 'addEventListener')
    try {
      sdk.init.mockImplementation(() => {
        throw new Error('Initialization unavailable')
      })
      await import('@/instrumentation-client')
      const { currentSentry, startSentry, withSentry } =
        await import('@shared/lib/telemetry/browser-sentry')
      const task = vi.fn()
      withSentry(task)
      for (const delay of [1, 1000, 2000, 10_000]) {
        await vi.advanceTimersByTimeAsync(delay)
        await vi.dynamicImportSettled()
      }
      expect(sdk.init).toHaveBeenCalledTimes(3)
      expect(currentSentry()).toBeUndefined()
      expect(task).not.toHaveBeenCalled()

      await startSentry(() => undefined)
      expect(task).toHaveBeenCalledOnce()
    } finally {
      for (const [type, listener] of listeners.mock.calls) {
        if (type === 'error' || type === 'unhandledrejection')
          window.removeEventListener(type, listener)
      }
      listeners.mockRestore()
      readyState.mockRestore()
      vi.useRealTimers()
    }
  })

  it('starts the SDK after the current task instead of during module evaluation', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    await import('@/instrumentation-client')
    expect(sdk.init).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalledTimes(1))
  })

  it('reports errors and rejections raised before the start as unhandled', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    await import('@/instrumentation-client')
    const error = new Error('Early failure')
    const reason = new Error('Early rejection')
    window.dispatchEvent(new ErrorEvent('error', { error, message: error.message }))
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))
    expect(sdk.captureException).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(sdk.captureException).toHaveBeenCalledTimes(2))
    expect(sdk.captureException).toHaveBeenCalledWith(error, {
      mechanism: { type: 'auto.browser.global_handlers.onerror', handled: false },
    })
    expect(sdk.captureException).toHaveBeenCalledWith(reason, {
      mechanism: { type: 'auto.browser.global_handlers.onunhandledrejection', handled: false },
    })
    expect(sdk.init.mock.invocationCallOrder[0]).toBeLessThan(
      sdk.captureException.mock.invocationCallOrder[0],
    )
    const sdkHandler = vi.fn()
    window.addEventListener('error', sdkHandler)
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('Handled by the SDK') }))
    window.removeEventListener('error', sdkHandler)
    expect(sdkHandler).toHaveBeenCalledTimes(1)
    expect(sdk.captureException).toHaveBeenCalledTimes(2)
  })

  it('keeps a navigation before the start as a breadcrumb without ending the page load', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    const instrumentation = await import('@/instrumentation-client')
    instrumentation.onRouterTransitionStart('/pt/dashboard/properties', 'push')
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalledTimes(1))
    expect(sdk.captureRouterTransitionStart).not.toHaveBeenCalled()
    expect(sdk.addBreadcrumb).toHaveBeenCalledWith({
      category: 'navigation',
      data: { to: '/pt/dashboard/properties', type: 'push' },
    })
    instrumentation.onRouterTransitionStart('/pt/dashboard/contracts', 'push')
    expect(sdk.captureRouterTransitionStart).toHaveBeenCalledWith('/pt/dashboard/contracts', 'push')
  })

  it('does not keep a private navigation that happens before the start', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.test/1')
    const instrumentation = await import('@/instrumentation-client')
    instrumentation.onRouterTransitionStart('/pt/dashboard/face_check/my-verifications', 'push')
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalledTimes(1))
    expect(sdk.addBreadcrumb).not.toHaveBeenCalled()
    expect(sdk.captureRouterTransitionStart).not.toHaveBeenCalled()
  })
})
