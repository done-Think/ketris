import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { dataImportContainer } from '@server/data-import/container'
import {
  parseUploadedFile,
  readSpreadsheetUploadForm,
  withErrorHandling,
} from '@server/shared/http'
import { resolveRequestLocale } from '@server/shared/http/request-locale'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const file = parseUploadedFile(await readSpreadsheetUploadForm(request))

  const rows = await dataImportContainer.previewPropertyImportUseCase.execute({
    actorTenantId: actor.tenantId,
    actorId: actor.sub,
    actorRole: actor.role,
    locale: resolveRequestLocale(request),
    body: new Uint8Array(await file.arrayBuffer()),
  })

  return NextResponse.json({ rows })
})
