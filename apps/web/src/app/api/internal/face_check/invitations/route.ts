import { NextRequest, NextResponse } from 'next/server'
import {
  requireSchedulerAuth,
  schedulerResponseHeaders as headers,
} from '@server/shared/http/require-scheduler-auth'
import { processFaceCheckInvitationEmails } from '@server/face_check/invitation-emails'
import { flushFaceCheckReports, reportFaceCheckFailure } from '@server/face_check/http/telemetry'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const refused = requireSchedulerAuth(request, {
    secretEnv: 'FACE_CHECK_RETENTION_SECRET',
    notConfiguredCode: 'WORKER_NOT_CONFIGURED',
  })
  if (refused) return refused
  try {
    const result = await processFaceCheckInvitationEmails({ limit: 25, budgetMs: 20000 })
    if (result.failed > 0) flushFaceCheckReports()
    return NextResponse.json(result, { status: result.failed > 0 ? 503 : 200, headers })
  } catch (error) {
    reportFaceCheckFailure('invitation_email', error)
    flushFaceCheckReports()
    return NextResponse.json(
      { error: { code: 'INVITATION_EMAIL_UNAVAILABLE' } },
      { status: 503, headers },
    )
  }
}
