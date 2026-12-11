import type { NextRequest } from 'next/server'
import { authContainer } from '@server/auth/container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import type { InspectionActor } from './types/inspection'

export async function requireInspectionActor(request: NextRequest): Promise<InspectionActor> {
  const actor = await requireBearerAuth(request, authContainer.tokenService)
  return { actorTenantId: actor.tenantId, actorId: actor.sub, actorRole: actor.role }
}
