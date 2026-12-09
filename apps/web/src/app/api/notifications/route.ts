import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { notificationsContainer } from '@server/notifications/container'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const { items, unreadCount } = await notificationsContainer.listNotificationsUseCase.execute({
    actorId: actor.sub,
  })
  return NextResponse.json({
    items: items.map((item) => ({
      id: item.id,
      kind: item.kind,
      params: item.params,
      href: item.href,
      read: item.readAt !== null,
      createdAt: item.createdAt.toISOString(),
    })),
    unreadCount,
  })
})
