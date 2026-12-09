import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { contractsContainer } from '@server/contracts/container'
import { safeEqual } from '@server/instagram/public/token-vault'
import { UnauthorizedError } from '@server/shared/errors'
import { withErrorHandling } from '@server/shared/http'

export const runtime = 'nodejs'
export const maxDuration = 120

export const GET = withErrorHandling(async (request: NextRequest) => {
  const secret = process.env.CRON_SECRET
  if (!secret || !safeEqual(request.headers.get('authorization') ?? '', `Bearer ${secret}`))
    throw new UnauthorizedError()
  return NextResponse.json(
    await contractsContainer.runContractLifecycleJobsUseCase.execute(new Date()),
  )
})
