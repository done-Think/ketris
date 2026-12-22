import type { NextRequest } from 'next/server'

import { AppError, UnauthorizedError } from '@server/shared/errors'
import { isAuthenticationError } from '@server/security/authentication-errors'
import { SubscriptionOverdueError, TrialExpiredError } from '@server/platform/public/trial-access'
import { resolveRequestLocale } from '@server/shared/http/request-locale'
import { validationMessage } from '@server/shared/http/validation-messages'
import {
  allowsApiRequestAfterTrial,
  isTrialRestrictedRole,
} from '@shared/lib/auth/trial-expired-access'
import { allowsApiRequestWhileOverdue } from '@shared/lib/auth/overdue-access'

import type { AccessTokenPayload, TokenService } from './application/ports/token-service.port'

export async function requireBearerAuth(
  request: NextRequest,
  tokenService: TokenService,
): Promise<AccessTokenPayload> {
  const header = request.headers.get('authorization')
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null

  if (!token) {
    throw new UnauthorizedError()
  }

  const actor = await verifyToken(token, tokenService)
  if (
    actor.tenantSuspended &&
    isTrialRestrictedRole(actor.role) &&
    !allowsApiRequestWhileOverdue(request.nextUrl.pathname, actor.sub)
  )
    throw new SubscriptionOverdueError(
      validationMessage(resolveRequestLocale(request), 'subscriptionOverdue'),
    )
  if (
    actor.tenantTrialExpired &&
    isTrialRestrictedRole(actor.role) &&
    !allowsApiRequestAfterTrial(request.method, request.nextUrl.pathname)
  )
    throw new TrialExpiredError(validationMessage(resolveRequestLocale(request), 'trialExpired'))

  return actor
}

async function verifyToken(token: string, tokenService: TokenService): Promise<AccessTokenPayload> {
  try {
    return await tokenService.verify(token)
  } catch (error) {
    if (isAuthenticationError(error)) {
      if (error instanceof AppError) throw error
      throw new UnauthorizedError()
    }
    throw error
  }
}
