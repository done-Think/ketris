import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { platformContainer } from '@server/platform/container'
import { startTenantSubscriptionRequestSchema } from '@server/platform/schemas/tenant-subscription.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const subscription = await platformContainer.getTenantSubscriptionUseCase.execute({
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
  })

  return NextResponse.json({ subscription }, { status: 200 })
})

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const { paymentMethod } = await parseJsonBody(request, startTenantSubscriptionRequestSchema)
  const started = await platformContainer.startTenantSubscriptionUseCase.execute({
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    paymentMethod,
  })

  return NextResponse.json(started, { status: 200 })
})
