import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { platformContainer } from '@server/platform/container'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const plans = await platformContainer.listTenantPlanOptionsUseCase.execute({
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
  })

  return NextResponse.json({ plans }, { status: 200 })
})
