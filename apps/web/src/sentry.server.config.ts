import * as Sentry from '@sentry/nextjs'
import {
  beforeFaceCheckBreadcrumb,
  beforeFaceCheckLog,
  beforeSendFaceCheckEvent,
  beforeSendFaceCheckTransaction,
  faceCheckPrivacyIntegration,
  faceCheckTracesSampler,
} from '@shared/lib/face-check-telemetry-privacy'

import { withInstagramTelemetry } from '@shared/lib/telemetry/instagram-telemetry'
import { withSensitiveDataScrubbing } from '@shared/lib/telemetry/sensitive-data-scrubber'

Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_ENV ?? process.env.VERCEL_ENV ?? 'development',
  tracesSampler: faceCheckTracesSampler(process.env.NODE_ENV === 'development' ? 1.0 : 0.1),
  // Never attach local variables or default PII (user IP, cookies) to server events (DTK-262).
  includeLocalVariables: false,
  sendDefaultPii: false,
  ...withSensitiveDataScrubbing(
    withInstagramTelemetry({
      beforeSend: beforeSendFaceCheckEvent,
      beforeSendTransaction: beforeSendFaceCheckTransaction,
      beforeBreadcrumb: beforeFaceCheckBreadcrumb,
      beforeSendLog: beforeFaceCheckLog,
    }),
  ),
  integrations: [faceCheckPrivacyIntegration()],
})
