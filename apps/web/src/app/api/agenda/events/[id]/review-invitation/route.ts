import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { agendaContainer } from '@server/agenda/container'
import { agendaEventIdParamsSchema } from '@server/agenda/schemas/agenda-event.schema'
import type { AgendaRouteContext } from '@server/agenda/types/route-context'
import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { parseRouteParams, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest, context: AgendaRouteContext) => {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  const { id } = await parseRouteParams(context.params, agendaEventIdParamsSchema)

  const invitation = await agendaContainer.getAgendaVisitReviewInvitationUseCase.execute({
    actorTenantId: actor.tenantId,
    actorRole: actor.role,
    actorUserId: actor.sub,
    id,
  })

  return NextResponse.json({ invitation }, { headers: { 'Cache-Control': 'no-store' } })
})
