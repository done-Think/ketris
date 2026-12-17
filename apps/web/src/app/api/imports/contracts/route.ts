import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { dataImportContainer } from '@server/data-import/container'
import { contractImportCommitRequestSchema } from '@server/data-import/schemas/contract-import.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const maxDuration = 120

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const body = await parseJsonBody(request, contractImportCommitRequestSchema)

  const results = await dataImportContainer.commitContractImportUseCase.execute({
    actorTenantId: actor.tenantId,
    actorId: actor.sub,
    actorRole: actor.role,
    rows: body.rows,
  })

  return NextResponse.json({ results })
})
