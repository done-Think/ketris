import { NextRequest, NextResponse } from 'next/server'
import {
  requireSchedulerAuth,
  schedulerResponseHeaders as headers,
} from '@server/shared/http/require-scheduler-auth'
import { processPendingFaceCheckAnalyses } from '@server/face_check/analysis-jobs'
import { flushFaceCheckReports, reportFaceCheckFailure } from '@server/face_check/http/telemetry'

export const runtime = 'nodejs'
export const maxDuration = 120

export async function GET(request: NextRequest) {
  const refused = requireSchedulerAuth(request, {
    secretEnv: 'FACE_CHECK_RETENTION_SECRET',
    notConfiguredCode: 'WORKER_NOT_CONFIGURED',
  })
  if (refused) return refused
  try {
    const result = await processPendingFaceCheckAnalyses()
    if (result.failed > 0) flushFaceCheckReports()
    return NextResponse.json(result, { status: result.failed > 0 ? 503 : 200, headers })
  } catch (error) {
    reportFaceCheckFailure('analysis_job', error)
    flushFaceCheckReports()
    return NextResponse.json({ error: { code: 'ANALYSIS_UNAVAILABLE' } }, { status: 503, headers })
  }
}
