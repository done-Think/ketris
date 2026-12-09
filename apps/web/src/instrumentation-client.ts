import { installFaceCheckBrowserPrivacy } from '@shared/lib/face-check-browser-privacy'
import {
  beforeFaceCheckBreadcrumb,
  beforeFaceCheckLog,
  beforeSendFaceCheckEvent,
  beforeSendFaceCheckTransaction,
  containsFaceCheckTelemetry,
  faceCheckBrowserPrivacyActive,
  faceCheckPrivacyIntegration,
  faceCheckPrivateSelector,
  faceCheckTracesSampler,
} from '@shared/lib/face-check-telemetry-privacy'
import { currentSentry, startSentry, withSentry } from '@shared/lib/telemetry/browser-sentry'
import { withInstagramTelemetry } from '@shared/lib/telemetry/instagram-telemetry'
import type { SentrySdk } from '@shared/types/browser-sentry'

const replayOptions: Parameters<SentrySdk['replayIntegration']>[0] = {
  maskAllText: true,
  maskAllInputs: true,
  blockAllMedia: true,
  block: [faceCheckPrivateSelector],
  networkDetailDenyUrls: [/face[_-]?check/i],
  beforeAddRecordingEvent: (event) =>
    faceCheckBrowserPrivacyActive() || containsFaceCheckTelemetry(event) ? null : event,
  beforeErrorSampling: (event) =>
    !faceCheckBrowserPrivacyActive() && !containsFaceCheckTelemetry(event),
}

function reportEarlyError(event: ErrorEvent) {
  const error = event.error ?? event.message
  withSentry((Sentry) =>
    Sentry.captureException(error, {
      mechanism: { type: 'auto.browser.global_handlers.onerror', handled: false },
    }),
  )
}

function reportEarlyRejection(event: PromiseRejectionEvent) {
  const reason = event.reason
  withSentry((Sentry) =>
    Sentry.captureException(reason, {
      mechanism: { type: 'auto.browser.global_handlers.onunhandledrejection', handled: false },
    }),
  )
}

if (!currentSentry()) {
  window.addEventListener('error', reportEarlyError)
  window.addEventListener('unhandledrejection', reportEarlyRejection)
}

let replayLoading: Promise<void> | undefined

function getReplay() {
  return currentSentry()
    ?.getClient()
    ?.getIntegrationByName<ReturnType<SentrySdk['replayIntegration']>>('Replay')
}

function addReplay() {
  withSentry((Sentry) => {
    if (!Sentry.isEnabled() || getReplay() || replayLoading || faceCheckBrowserPrivacyActive())
      return
    const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce
    replayLoading = Sentry.lazyLoadIntegration('replayIntegration', nonce)
      .then((replayIntegration) => {
        replayLoading = undefined
        if (
          !Sentry.isEnabled() ||
          getReplay() ||
          faceCheckBrowserPrivacyActive() ||
          document.querySelector(faceCheckPrivateSelector)
        )
          return
        Sentry.addIntegration(replayIntegration(replayOptions))
      })
      .catch(() => {
        replayLoading = undefined
      })
  })
}

const privacy = installFaceCheckBrowserPrivacy({
  getReplay,
  addReplay,
  clearBreadcrumbs: () =>
    withSentry((Sentry) => {
      Sentry.getCurrentScope().clearBreadcrumbs()
      Sentry.getIsolationScope().clearBreadcrumbs()
    }),
})

function initSentry(Sentry: SentrySdk) {
  if (!Sentry.isInitialized())
    Sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment:
        process.env.NEXT_PUBLIC_ENV ?? process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'development',
      tracesSampler: faceCheckTracesSampler(process.env.NODE_ENV === 'development' ? 1.0 : 0.1),
      ...withInstagramTelemetry({
        beforeSend: beforeSendFaceCheckEvent,
        beforeSendTransaction: beforeSendFaceCheckTransaction,
        beforeBreadcrumb: beforeFaceCheckBreadcrumb,
        beforeSendLog: beforeFaceCheckLog,
      }),
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,
      integrations: [faceCheckPrivacyIntegration()],
    })
  window.removeEventListener('error', reportEarlyError)
  window.removeEventListener('unhandledrejection', reportEarlyRejection)
}

function scheduleSentry() {
  const retryDelays = [1000, 2000]
  let retries = 0
  const start = () => {
    void startSentry(initSentry).catch(() => {
      const delay = retryDelays[retries++]
      if (delay !== undefined) setTimeout(start, delay)
    })
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 2000 })
  else setTimeout(start, 1)
}

if (document.readyState === 'complete') scheduleSentry()
else window.addEventListener('load', scheduleSentry, { once: true })

if (!faceCheckBrowserPrivacyActive()) addReplay()

export const onRouterTransitionStart = (href: string, navigationType: string) => {
  if (privacy.transition(href)) return
  const Sentry = currentSentry()
  if (Sentry) {
    Sentry.captureRouterTransitionStart(href, navigationType)
    return
  }
  withSentry((started) =>
    started.addBreadcrumb({ category: 'navigation', data: { to: href, type: navigationType } }),
  )
}
