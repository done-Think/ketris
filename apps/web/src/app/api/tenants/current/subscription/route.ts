import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { platformContainer } from '@server/platform/container'
import { startAccessPaymentRequestSchema } from '@server/platform/schemas/tenant-access-plan.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const plan = await platformContainer.getTenantAccessPlanUseCase.execute({
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
  })

  return NextResponse.json(
    {
      accessPlan: {
        ...plan,
        accessUntil: plan.accessUntil?.toISOString().slice(0, 10) ?? null,
        pendingDueDate: plan.pendingDueDate?.toISOString().slice(0, 10) ?? null,
      },
    },
    { status: 200 },
  )
})

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const { paymentMethod } = await parseJsonBody(request, startAccessPaymentRequestSchema)
  const started = await platformContainer.startAccessPaymentUseCase.execute({
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    paymentMethod,
  })

  return NextResponse.json(started, { status: 200 })
})
