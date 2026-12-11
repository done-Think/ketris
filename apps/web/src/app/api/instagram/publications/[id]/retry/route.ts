import type { NextRequest } from 'next/server'
import { after, NextResponse } from 'next/server'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'
import { instagramActor } from '@server/instagram/http/auth'
import { reportInstagramFailure } from '@server/instagram/http/report-failure'
import { instagramContainer } from '@server/instagram/container'
import { getInstagramConfig, instagramRequestMediaWaitMs } from '@server/instagram/config'
import { instagramRetrySchema } from '@server/instagram/schemas/publication.schema'
import type { InstagramPublicationContext } from '@server/instagram/types/http'

export const runtime = 'nodejs'
export const maxDuration = 120
export const POST = withErrorHandling(
  async (request: NextRequest, context: InstagramPublicationContext) => {
    const actor = await instagramActor(request)
    getInstagramConfig()
    const { id } = await context.params
    const { requestId } = await parseJsonBody(request, instagramRetrySchema)
    await instagramContainer.retry.execute(actor, id, requestId)
    after(async () => {
      try {
        await instagramContainer.process.execute(id, {
          waitForMediaMs: instagramRequestMediaWaitMs,
        })
      } catch (error) {
        reportInstagramFailure('publication_retry', error)
      }
    })
    return NextResponse.json({ queued: true }, { status: 202 })
  },
)
