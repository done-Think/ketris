import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import {
  PLATFORM_READER_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  await requirePlatformAdminRole(
    request,
    platformContainer.tokenService,
    platformContainer.platformAdminRepository,
    PLATFORM_READER_ROLES,
  )

  const overview = await platformContainer.getPlatformOverviewUseCase.execute()

  return NextResponse.json(overview, { status: 200 })
})
