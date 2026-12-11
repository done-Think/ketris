import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { withErrorHandling } from '@server/shared/http'
import { getInstagramConfig } from '@server/instagram/config'
import { instagramContainer } from '@server/instagram/container'
import { instagramImmediateDeletionBudgetMs } from '@server/instagram/domain/deletion-policy'
import { verifyInstagramSignedRequest } from '@server/instagram/http/signed-request'

export const runtime = 'nodejs'
export const maxDuration = 120

export const POST = withErrorHandling(async (request: NextRequest) => {
  const body = await request.formData()
  const userId = verifyInstagramSignedRequest(String(body.get('signed_request') ?? ''))
  const confirmation = await instagramContainer.deleteData.execute(
    userId,
    Date.now() + instagramImmediateDeletionBudgetMs,
  )
  const url = new URL('/api/instagram/deletion-status', getInstagramConfig().mediaOrigin)
  url.searchParams.set('receipt', confirmation)
  return NextResponse.json({ url: url.toString(), confirmation_code: confirmation })
})
