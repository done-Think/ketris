import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { reviewsContainer } from '@server/reviews/container'
import { requireReviewActor } from '@server/reviews/require-review-actor'
import {
  reviewIdParamsSchema,
  reviewReplyRequestSchema,
} from '@server/reviews/schemas/review-moderation.schema'
import type { ReviewIdRouteContext } from '@server/reviews/types/http'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: ReviewIdRouteContext) => {
    const actor = await requireReviewActor(request)
    const { id } = await parseRouteParams(context.params, reviewIdParamsSchema, request)
    const { body } = await parseJsonBody(request, reviewReplyRequestSchema)
    const reply = await reviewsContainer.replyToReviewUseCase.execute({
      actor,
      reviewId: id,
      body,
    })
    return NextResponse.json({ reply }, { status: 201 })
  },
)

export const PATCH = withErrorHandling(
  async (request: NextRequest, context: ReviewIdRouteContext) => {
    const actor = await requireReviewActor(request)
    const { id } = await parseRouteParams(context.params, reviewIdParamsSchema, request)
    const { body } = await parseJsonBody(request, reviewReplyRequestSchema)
    const reply = await reviewsContainer.updateReviewReplyUseCase.execute({
      actor,
      reviewId: id,
      body,
    })
    return NextResponse.json({ reply })
  },
)
