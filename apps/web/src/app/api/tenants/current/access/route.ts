import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { platformContainer } from '@server/platform/container'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const access = await platformContainer.getTenantAccessUseCase.execute({
    actorTenantId: actor.tenantId,
  })

  return NextResponse.json(
    {
      access: { ...access, accessUntil: access.accessUntil?.toISOString().slice(0, 10) ?? null },
    },
    { status: 200 },
  )
})
