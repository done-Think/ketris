import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { withErrorHandling } from '@server/shared/http'
import { instagramContainer } from '@server/instagram/container'
import { getInstagramConfig, instagramEnabled } from '@server/instagram/config'
import { safeEqual } from '@server/instagram/infrastructure/token-vault'
import { UnauthorizedError } from '@server/shared/errors'

export const runtime = 'nodejs'
export const maxDuration = 120

export const GET = withErrorHandling(async (request: NextRequest) => {
  const secret = process.env.CRON_SECRET
  if (!secret || !safeEqual(request.headers.get('authorization') ?? '', `Bearer ${secret}`))
    throw new UnauthorizedError()
  if (!instagramEnabled())
    return NextResponse.json({ processed: 0, refreshed: 0, refreshFailures: 0, skipped: true })
  getInstagramConfig()
  const result = await instagramContainer.maintenance.execute()
  return NextResponse.json(
    { ...result, skipped: false },
    { status: result.refreshFailures > 0 ? 500 : 200 },
  )
})
