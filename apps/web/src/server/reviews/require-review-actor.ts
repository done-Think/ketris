import type { NextRequest } from 'next/server'

import { authContainer } from '@server/auth/public/auth-container'
import { requireBearerAuth } from '@server/auth/require-bearer-auth'

import type { ReviewActor } from './types/review-application'

export async function requireReviewActor(request: NextRequest): Promise<ReviewActor> {
  const token = await requireBearerAuth(request, authContainer.tokenService)
  return { userId: token.sub, role: token.role, tenantId: token.tenantId }
}
