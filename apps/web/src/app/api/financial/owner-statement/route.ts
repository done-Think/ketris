import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { financialContainer } from '@server/financial/container'
import { toOwnerStatementResponse } from '@server/financial/application/owner-statement-response'
import { ownerStatementQuerySchema } from '@server/financial/schemas/charge-input.schema'
import { parseQuery, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const query = parseQuery(request, ownerStatementQuerySchema)

  const statement = await financialContainer.getOwnerStatementUseCase.execute({
    actorId: actor.sub,
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    month: query.month,
  })

  return NextResponse.json(toOwnerStatementResponse(statement), { status: 200 })
})
