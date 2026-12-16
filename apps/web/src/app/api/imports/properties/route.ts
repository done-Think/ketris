import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { dataImportContainer } from '@server/data-import/container'
import { propertyImportCommitRequestSchema } from '@server/data-import/schemas/property-import.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const body = await parseJsonBody(request, propertyImportCommitRequestSchema)

  const results = await dataImportContainer.commitPropertyImportUseCase.execute({
    actorTenantId: actor.tenantId,
    actorId: actor.sub,
    actorRole: actor.role,
    rows: body.rows,
  })

  return NextResponse.json({ results })
})
