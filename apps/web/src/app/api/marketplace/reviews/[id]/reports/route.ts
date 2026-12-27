import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { marketplaceContainer } from '@server/marketplace/container'
import {
  reviewReportParamsSchema,
  reviewReportRequestSchema,
} from '@server/marketplace/schemas/review-comments.schema'
import type { MarketplaceIdRouteContext } from '@server/marketplace/types/http'
import { getTrustedClientAddress } from '@server/security/client-key'
import { parseJsonBody, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(
  async (request: NextRequest, context: MarketplaceIdRouteContext) => {
    const { id } = await parseRouteParams(context.params, reviewReportParamsSchema, request)
    const body = await parseJsonBody(request, reviewReportRequestSchema)
    await marketplaceContainer.reportReviewCommentUseCase.execute({
      reviewId: id,
      clientAddress: getTrustedClientAddress(request.headers),
      reason: body.reason,
      details: body.details ?? null,
    })

    return new NextResponse(null, { status: 202 })
  },
)
