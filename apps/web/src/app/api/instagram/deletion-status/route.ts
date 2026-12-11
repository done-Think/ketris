import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withErrorHandling } from '@server/shared/http'
import { instagramContainer } from '@server/instagram/container'
import { legacyDeletionStatus } from '@server/instagram/http/signed-request'

export const GET = withErrorHandling(async (request: NextRequest) => {
  const receipt = request.nextUrl.searchParams.get('receipt') ?? ''
  const deletion = z.string().uuid().safeParse(receipt).success
    ? await instagramContainer.deletionStatus.execute(receipt)
    : legacyDeletionStatus(receipt)
  return NextResponse.json(
    {
      confirmation_code: deletion.code,
      status: deletion.status,
      requested_at: deletion.requestedAt?.toISOString() ?? null,
      completed_at: deletion.completedAt?.toISOString() ?? null,
      scope:
        'Instagram integration data stored by Ketris; site properties and posts already published on Instagram are not deleted.',
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
})
