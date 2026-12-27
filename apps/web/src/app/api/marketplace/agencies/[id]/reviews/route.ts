import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { marketplaceContainer } from '@server/marketplace/container'
import { publicReviewCommentsQuerySchema } from '@server/marketplace/schemas/review-comments.schema'
import { marketplaceIdParamsSchema } from '@server/marketplace/schemas/route-params.schema'
import type { MarketplaceIdRouteContext } from '@server/marketplace/types/http'
import { parseQuery, parseRouteParams, withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(
  async (request: NextRequest, context: MarketplaceIdRouteContext) => {
    const { id } = await parseRouteParams(context.params, marketplaceIdParamsSchema, request)
    const query = parseQuery(request, publicReviewCommentsQuerySchema)
    const page = await marketplaceContainer.listAgencyReviewCommentsUseCase.execute({
      id,
      ...query,
    })

    return NextResponse.json(page, { headers: { 'Cache-Control': 'no-store' } })
  },
)
