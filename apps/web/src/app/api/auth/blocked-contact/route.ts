import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { BlockedContactLimitReachedError } from '@server/auth/domain/errors'
import { blockedContactRequestSchema } from '@server/auth/schemas/blocked-contact.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const body = await parseJsonBody(request, blockedContactRequestSchema)

  try {
    await authContainer.sendBlockedAccountMessageUseCase.execute(body)
  } catch (error) {
    if (error instanceof BlockedContactLimitReachedError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        {
          status: 429,
          headers: { 'Retry-After': String(error.retryAfter), 'Cache-Control': 'no-store' },
        },
      )
    }
    throw error
  }

  return NextResponse.json({ sent: true }, { status: 202 })
})
