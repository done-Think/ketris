import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import {
  REVIEW_MODERATOR_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { reviewsContainer } from '@server/reviews/container'
import { reviewModerationParamsSchema } from '@server/reviews/schemas/review-moderation.schema'
import type { ReviewModerationRouteContext } from '@server/reviews/types/http'
import { parseRouteParams, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(
  async (request: NextRequest, context: ReviewModerationRouteContext) => {
    await requirePlatformAdminRole(
      request,
      platformContainer.tokenService,
      platformContainer.platformAdminRepository,
      REVIEW_MODERATOR_ROLES,
    )
    const { reviewId } = await parseRouteParams(
      context.params,
      reviewModerationParamsSchema,
      request,
    )
    const detail = await reviewsContainer.getReviewModerationDetailUseCase.execute(reviewId)
    return NextResponse.json(detail, { headers: { 'Cache-Control': 'no-store' } })
  },
)
