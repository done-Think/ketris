import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { saveOwnLocaleRequestSchema } from '@server/auth/schemas/own-locale.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const PUT = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const body = await parseJsonBody(request, saveOwnLocaleRequestSchema)

  await authContainer.saveOwnLocaleUseCase.execute({ userId: actor.sub, locale: body.locale })

  return new NextResponse(null, { status: 204 })
})
