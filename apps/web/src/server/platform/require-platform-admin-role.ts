import type { NextRequest } from 'next/server'

import { ForbiddenError, UnauthorizedError } from '@server/shared/errors'
import { REVIEW_MODERATOR_ROLES as SHARED_REVIEW_MODERATOR_ROLES } from '@shared/contracts/platform/review-moderators'

import type { PlatformAdminRepository } from './application/ports/platform-admin-repository.port'
import type { PlatformTokenService } from './application/ports/platform-token-service.port'
import type { PlatformAdmin, PlatformAdminRole } from './types/platform-admin'
import { requirePlatformBearerAuth } from './require-platform-bearer-auth'

export const BILLING_EDITOR_ROLES: readonly PlatformAdminRole[] = ['ADMIN']

export const PLATFORM_MANAGER_ROLES: readonly PlatformAdminRole[] = ['ADMIN']

/** Operational reads (overview, tenants, plans, health): every active platform admin. */
export const PLATFORM_READER_ROLES: readonly PlatformAdminRole[] = ['ADMIN', 'ADMIN_AGENT', 'AGENT']

/** Reads that expose PII or money (tenant users, finance, platform admins). AGENT is excluded. */
export const PLATFORM_SENSITIVE_READER_ROLES: readonly PlatformAdminRole[] = [
  'ADMIN',
  'ADMIN_AGENT',
]

export const REVIEW_MODERATOR_ROLES: readonly PlatformAdminRole[] = SHARED_REVIEW_MODERATOR_ROLES

export async function requirePlatformAdminRole(
  request: NextRequest,
  tokenService: PlatformTokenService,
  platformAdminRepository: PlatformAdminRepository,
  allowedRoles: readonly PlatformAdminRole[],
): Promise<PlatformAdmin> {
  const { sub } = await requirePlatformBearerAuth(request, tokenService)
  const admin = await platformAdminRepository.findById(sub)

  if (!admin || !admin.active) {
    throw new UnauthorizedError()
  }

  if (!allowedRoles.includes(admin.role)) {
    throw new ForbiddenError()
  }

  return admin
}
