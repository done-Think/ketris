import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { reviewsContainer } from '@server/reviews/container'
import {
  invitationReviewRequestSchema,
  reviewInvitationTokenParamsSchema,
} from '@server/reviews/schemas/review-invitation.schema'
import type { ReviewInvitationRouteContext } from '@server/reviews/types/http'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

const noStore = { 'Cache-Control': 'no-store' }

export const GET = withErrorHandling(
  async (_request: NextRequest, context: ReviewInvitationRouteContext) => {
    const { token } = await parseRouteParams(context.params, reviewInvitationTokenParamsSchema)
    const review = await reviewsContainer.getInvitationReviewUseCase.execute(token)
    return NextResponse.json(review, { headers: noStore })
  },
)

export const POST = withErrorHandling(
  async (request: NextRequest, context: ReviewInvitationRouteContext) => {
    const { token } = await parseRouteParams(context.params, reviewInvitationTokenParamsSchema)
    const body = await parseJsonBody(request, invitationReviewRequestSchema)
    const review = await reviewsContainer.submitInvitationReviewUseCase.execute({ token, ...body })
    return NextResponse.json(review, { status: 201, headers: noStore })
  },
)

export const PATCH = withErrorHandling(
  async (request: NextRequest, context: ReviewInvitationRouteContext) => {
    const { token } = await parseRouteParams(context.params, reviewInvitationTokenParamsSchema)
    const body = await parseJsonBody(request, invitationReviewRequestSchema)
    const review = await reviewsContainer.updateInvitationReviewUseCase.execute({ token, ...body })
    return NextResponse.json(review, { headers: noStore })
  },
)
