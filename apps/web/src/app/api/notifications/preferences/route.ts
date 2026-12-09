import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { notificationsContainer } from '@server/notifications/container'
import { notificationPreferenceSchema } from '@server/notifications/schemas/notification.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const items = await notificationsContainer.listNotificationPreferencesUseCase.execute({
    actorId: actor.sub,
  })
  return NextResponse.json({ items })
})

export const PUT = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const preference = await parseJsonBody(request, notificationPreferenceSchema)
  await notificationsContainer.saveNotificationPreferenceUseCase.execute({
    actorId: actor.sub,
    actorTenantId: actor.tenantId,
    preference,
  })
  return NextResponse.json(preference)
})
