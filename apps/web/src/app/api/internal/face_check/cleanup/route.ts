import { NextRequest, NextResponse } from 'next/server'
import {
  requireSchedulerAuth,
  schedulerResponseHeaders as headers,
} from '@server/shared/http/require-scheduler-auth'
import { purgeFaceCheckEvidence } from '@server/face_check/purge'
import { flushFaceCheckReports, reportFaceCheckFailure } from '@server/face_check/http/telemetry'

export const runtime = 'nodejs'
export const maxDuration = 300

export async function GET(request: NextRequest) {
  const refused = requireSchedulerAuth(request, {
    secretEnv: 'FACE_CHECK_RETENTION_SECRET',
    notConfiguredCode: 'RETENTION_NOT_CONFIGURED',
  })
  if (refused) return refused
  try {
    const result = await purgeFaceCheckEvidence({ limit: 50 })
    if (result.failed > 0) flushFaceCheckReports()
    return NextResponse.json(result, { status: result.failed > 0 ? 503 : 200, headers })
  } catch (error) {
    reportFaceCheckFailure('evidence_purge', error)
    flushFaceCheckReports()
    return NextResponse.json({ error: { code: 'RETENTION_UNAVAILABLE' } }, { status: 503, headers })
  }
}
