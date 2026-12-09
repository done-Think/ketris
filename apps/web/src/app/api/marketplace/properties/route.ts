import type { NextRequest } from 'next/server'
import { after, NextResponse } from 'next/server'

import { marketplaceContainer } from '@server/marketplace/container'
import { validatedSearchPropertiesQuerySchema } from '@server/marketplace/schemas/search-properties.schema'
import { parseQuery, withErrorHandling } from '@server/shared/http'

export const dynamic = 'force-dynamic'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const query = parseQuery(request, validatedSearchPropertiesQuerySchema)
  const { items, totalCount, page, pageSize, mapLocationsPending } =
    await marketplaceContainer.searchPropertiesUseCase.execute(query, after)

  return NextResponse.json(
    { properties: items, totalCount, page, pageSize, mapLocationsPending },
    { status: 200 },
  )
})
