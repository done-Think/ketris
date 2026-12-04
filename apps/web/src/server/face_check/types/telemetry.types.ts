import type { faceCheckDiagnosticOperations } from '@shared/lib/face-check-telemetry-privacy'

export type FaceCheckDiagnosticOperation = (typeof faceCheckDiagnosticOperations)[number]

export interface FaceCheckFailure {
  operation?: FaceCheckDiagnosticOperation
  code?: string
}
