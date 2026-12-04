import * as Sentry from '@sentry/nextjs'
import { after } from 'next/server'

import { AppError } from '@server/shared/errors'
import { FailureThrottle } from '@server/shared/observability/failure-throttle'
import { isFaceCheckDiagnosticCode } from '@shared/lib/face-check-telemetry-privacy'

import type { FaceCheckDiagnosticOperation, FaceCheckFailure } from '../types/telemetry.types'

const throttle = new FailureThrottle()

export function reportUnexpectedFaceCheckFailure(failure: FaceCheckFailure = {}) {
  const code = isFaceCheckDiagnosticCode(failure.code) ? failure.code : 'INTERNAL_ERROR'
  if (!throttle.allows(`${failure.operation ?? 'request'}:${code}`)) return
  try {
    sendDiagnostic(code, failure.operation)
  } catch {
    console.error('[face_check] Failure report could not be sent.')
  }
}

function sendDiagnostic(code: string, operation: FaceCheckFailure['operation']) {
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
        ...(operation ? { operation } : {}),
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

export function flushFaceCheckReports() {
  after(() => Sentry.flush(2000))
}
