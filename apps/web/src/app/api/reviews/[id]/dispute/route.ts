import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { reviewsContainer } from '@server/reviews/container'
import { requireReviewActor } from '@server/reviews/require-review-actor'
import {
  reviewDisputeRequestSchema,
  reviewIdParamsSchema,
} from '@server/reviews/schemas/review-moderation.schema'
import type { ReviewIdRouteContext } from '@server/reviews/types/http'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: ReviewIdRouteContext) => {
    const actor = await requireReviewActor(request)
    const { id } = await parseRouteParams(context.params, reviewIdParamsSchema, request)
    const body = await parseJsonBody(request, reviewDisputeRequestSchema)
    const dispute = await reviewsContainer.disputeReviewUseCase.execute({
      actor,
      reviewId: id,
      ...body,
    })
    return NextResponse.json({ dispute }, { status: 201 })
  },
)
