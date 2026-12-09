import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { notificationsContainer } from '@server/notifications/container'
import { markNotificationsReadRequestSchema } from '@server/notifications/schemas/notification.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const body = await parseJsonBody(request, markNotificationsReadRequestSchema)
  await notificationsContainer.markNotificationsReadUseCase.execute({
    actorId: actor.sub,
    ids: body.ids,
  })
  return new NextResponse(null, { status: 204 })
})
