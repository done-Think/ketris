import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import {
  REVIEW_MODERATOR_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { reviewsContainer } from '@server/reviews/container'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  await requirePlatformAdminRole(
    request,
    platformContainer.tokenService,
    platformContainer.platformAdminRepository,
    REVIEW_MODERATOR_ROLES,
  )
  const summary = await reviewsContainer.getReviewModerationSummaryUseCase.execute()
  return NextResponse.json(summary, { headers: { 'Cache-Control': 'no-store' } })
})
