import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import {
  REVIEW_MODERATOR_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { reviewsContainer } from '@server/reviews/container'
import {
  reviewModerationDecisionRequestSchema,
  reviewModerationParamsSchema,
} from '@server/reviews/schemas/review-moderation.schema'
import type { ReviewModerationRouteContext } from '@server/reviews/types/http'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: ReviewModerationRouteContext) => {
    const moderator = await requirePlatformAdminRole(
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
    const body = await parseJsonBody(request, reviewModerationDecisionRequestSchema)
    const result = await reviewsContainer.decideReviewModerationUseCase.execute({
      moderatorId: moderator.id,
      reviewId,
      ...body,
    })
    return NextResponse.json(result, { status: 201 })
  },
)
