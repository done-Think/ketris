import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { reviewsContainer } from '@server/reviews/container'
import { requireReviewActor } from '@server/reviews/require-review-actor'
import { receivedReviewsQuerySchema } from '@server/reviews/schemas/review-moderation.schema'
import { parseQuery, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const actor = await requireReviewActor(request)
  const query = parseQuery(request, receivedReviewsQuerySchema)
  const page = await reviewsContainer.listReceivedReviewsUseCase.execute({ actor, ...query })
  return NextResponse.json(page, { headers: { 'Cache-Control': 'no-store' } })
})
