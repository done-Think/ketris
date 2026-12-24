import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import {
  REVIEW_MODERATOR_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { reviewsContainer } from '@server/reviews/container'
import { reviewModerationQueueQuerySchema } from '@server/reviews/schemas/review-moderation.schema'
import { parseQuery, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  await requirePlatformAdminRole(
    request,
    platformContainer.tokenService,
    platformContainer.platformAdminRepository,
    REVIEW_MODERATOR_ROLES,
  )
  const query = parseQuery(request, reviewModerationQueueQuerySchema)
  const page = await reviewsContainer.listReviewModerationQueueUseCase.execute(query)
  return NextResponse.json(page, { headers: { 'Cache-Control': 'no-store' } })
})
