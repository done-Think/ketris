import * as Sentry from '@sentry/nextjs'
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
import { withInstagramTelemetry } from '@shared/lib/telemetry/instagram-telemetry'

const replayOptions: Parameters<typeof Sentry.replayIntegration>[0] = {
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

let replayLoading: Promise<void> | undefined

function getReplay() {
  return Sentry.getClient()?.getIntegrationByName<ReturnType<typeof Sentry.replayIntegration>>(
    'Replay',
  )
}

function addReplay() {
  if (!Sentry.isEnabled() || getReplay() || replayLoading || faceCheckBrowserPrivacyActive()) return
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
}

const privacy = installFaceCheckBrowserPrivacy({
  getReplay,
  addReplay,
  clearBreadcrumbs: () => {
    Sentry.getCurrentScope().clearBreadcrumbs()
    Sentry.getIsolationScope().clearBreadcrumbs()
  },
})

if (!Sentry.isInitialized()) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_ENV ?? process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'development',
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
}

if (!faceCheckBrowserPrivacyActive()) addReplay()

export const onRouterTransitionStart = (href: string, navigationType: string) => {
  if (!privacy.transition(href)) Sentry.captureRouterTransitionStart(href, navigationType)
}
