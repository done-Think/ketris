import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import { toTrialTenantResponse } from '@server/platform/domain/platform-invoice'
import { toPlatformTenantResponse } from '@server/platform/domain/platform-tenant.entity'
import {
  PLATFORM_SENSITIVE_READER_ROLES,
  requirePlatformAdminRole,
} from '@server/platform/require-platform-admin-role'
import { withErrorHandling } from '@server/shared/http'

export const GET = withErrorHandling(async (request: NextRequest) => {
  await requirePlatformAdminRole(
    request,
    platformContainer.tokenService,
    platformContainer.platformAdminRepository,
    PLATFORM_SENSITIVE_READER_ROLES,
  )

  const { accounts, trialsEndingSoon, ...finance } =
    await platformContainer.getPlatformFinanceUseCase.execute()

  return NextResponse.json(
    {
      ...finance,
      accounts: accounts.map(toPlatformTenantResponse),
      trialsEndingSoon: trialsEndingSoon.map(toTrialTenantResponse),
    },
    { status: 200 },
  )
})
