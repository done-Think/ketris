import { authContainer } from '@server/auth/public/auth-container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'
import { SubscriptionOverdueError } from '@server/platform/public/trial-access'
import { UnauthorizedError } from '@server/shared/errors'
import { resolveRequestLocale } from '@server/shared/http/request-locale'
import { validationMessage } from '@server/shared/http/validation-messages'
import { isTrialRestrictedRole } from '@shared/lib/auth/trial-expired-access'
import { getServerSession } from 'next-auth'
import { authOptions } from '@server/auth/session/auth-options'
import type { NextRequest } from 'next/server'
import type { User } from '@server/auth/domain/user.entity'
import type { MaintenanceActor } from './types/maintenance-ticket'

export async function requireMaintenanceActor(
  request: NextRequest,
  allowSession = false,
): Promise<MaintenanceActor> {
  let userId: string | undefined
  let tenantId: string | undefined
  const usesBearer = request.headers.has('authorization') || !allowSession
  if (usesBearer) {
    const token = await requireBearerAuth(request, authContainer.tokenService)
    userId = token.sub
    tenantId = token.tenantId
  } else {
    const session = await getServerSession(authOptions)
    if (session?.scope === 'tenant') {
      userId = session.user?.id
      tenantId = session.tenantId
    }
  }
  if (!userId || !tenantId) throw new UnauthorizedError()
  const user = await authContainer.userRepository.findById(userId)
  if (!user || !user.active || user.tenantId !== tenantId || !user.membershipApprovedAt)
    throw new UnauthorizedError()
  if (!usesBearer) assertSessionAccountOpen(request, user.tenantStatus, user.role)
  return {
    actorId: user.id,
    actorTenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
  }
}

function assertSessionAccountOpen(
  request: NextRequest,
  tenantStatus: User['tenantStatus'],
  role: User['role'],
): void {
  if (tenantStatus === 'BLOCKED' || tenantStatus === 'CANCELED') throw new UnauthorizedError()
  if (tenantStatus === 'SUSPENDED' && isTrialRestrictedRole(role))
    throw new SubscriptionOverdueError(
      validationMessage(resolveRequestLocale(request), 'subscriptionOverdue'),
    )
}
