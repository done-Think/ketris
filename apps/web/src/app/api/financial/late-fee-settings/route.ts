import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { toLateFeeSettingsResponse } from '@server/financial/application/charge-response'
import { financialContainer } from '@server/financial/container'
import { updateLateFeeSettingsRequestSchema } from '@server/financial/schemas/late-fee-settings.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)

  const settings = await financialContainer.getLateFeeSettingsUseCase.execute({
    actorId: actor.sub,
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
  })

  return NextResponse.json(toLateFeeSettingsResponse(settings), { status: 200 })
})

export const PUT = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const body = await parseJsonBody(request, updateLateFeeSettingsRequestSchema)

  const settings = await financialContainer.updateLateFeeSettingsUseCase.execute({
    actorId: actor.sub,
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    lateFeeRate: body.lateFeeRate,
    monthlyInterestRate: body.monthlyInterestRate,
  })

  return NextResponse.json(toLateFeeSettingsResponse(settings), { status: 200 })
})
