import { NextRequest, NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import { withErrorHandling } from '@server/shared/http'
import {
  requireSchedulerAuth,
  schedulerResponseHeaders as headers,
} from '@server/shared/http/require-scheduler-auth'

export const runtime = 'nodejs'
export const maxDuration = 300

export const GET = withErrorHandling(async (request: NextRequest) => {
  const refused = requireSchedulerAuth(request, {
    secretEnv: 'PLATFORM_BILLING_SECRET',
    notConfiguredCode: 'PLATFORM_BILLING_NOT_CONFIGURED',
  })
  if (refused) return refused
  const result = await platformContainer.runPlatformBillingUseCase.execute()

  return NextResponse.json(result, { status: 200, headers })
})
