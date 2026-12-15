import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { agencyDashboardContainer } from '@server/agency-dashboard/container'
import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)

  const onboarding = await agencyDashboardContainer.dismissAgencyOnboardingUseCase.execute({
    actorTenantId: actor.tenantId,
    actorId: actor.sub,
    actorRole: actor.role,
  })

  return NextResponse.json(onboarding, { status: 200 })
})
