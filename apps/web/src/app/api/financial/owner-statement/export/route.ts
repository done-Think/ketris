import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { financialContainer } from '@server/financial/container'
import { exportOwnerStatementQuerySchema } from '@server/financial/schemas/charge-input.schema'
import { parseQuery, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const query = parseQuery(request, exportOwnerStatementQuerySchema)

  const file = await financialContainer.exportOwnerStatementUseCase.execute({
    actorId: actor.sub,
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    month: query.month,
    locale: query.locale,
    format: query.format,
  })

  return new NextResponse(
    typeof file.content === 'string' ? file.content : Buffer.from(file.content),
    {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename="${file.fileName}"`,
        'Cache-Control': 'private, no-store',
      },
    },
  )
})
