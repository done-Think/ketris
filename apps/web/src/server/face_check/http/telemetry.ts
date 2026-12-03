import * as Sentry from '@sentry/nextjs'

import { AppError } from '@server/shared/errors'
import { isFaceCheckDiagnosticCode } from '@shared/lib/face-check-telemetry-privacy'

import type { FaceCheckDiagnosticOperation, FaceCheckFailure } from '../types/telemetry.types'

export function reportUnexpectedFaceCheckFailure(failure: FaceCheckFailure = {}) {
  const code = isFaceCheckDiagnosticCode(failure.code) ? failure.code : 'INTERNAL_ERROR'
  Sentry.withScope((scope) => {
    // A strict event allowlist also removes inherited request URLs, user context and breadcrumbs.
    // Capture tokens and personal data must never reach diagnostic events.
    scope.addEventProcessor((event) => ({
      event_id: event.event_id,
      timestamp: event.timestamp,
      platform: 'javascript',
      level: 'error',
      message: 'face_check.unexpected_failure',
      tags: {
        module: 'face_check',
        code,
        ...(failure.operation ? { operation: failure.operation } : {}),
      },
    }))
    Sentry.captureMessage('face_check.unexpected_failure', 'error')
  })
}

export function reportFaceCheckFailure(operation: FaceCheckDiagnosticOperation, error: unknown) {
  reportUnexpectedFaceCheckFailure({
    operation,
    code: error instanceof AppError ? error.code : 'INTERNAL_ERROR',
  })
}
