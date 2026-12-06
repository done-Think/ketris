import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { platformContainer } from '@server/platform/container'
import { TooManyPlatformLoginAttemptsError } from '@server/platform/domain/errors'
import { toAuthenticatedPlatformAdminResponse } from '@server/platform/domain/platform-admin.entity'
import { loginPlatformRequestSchema } from '@server/platform/schemas/login-platform.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const body = await parseJsonBody(request, loginPlatformRequestSchema)

  try {
    const { admin, accessToken, refreshToken } =
      await platformContainer.loginPlatformAdminUseCase.execute({
        email: body.email,
        password: body.password,
      })

    return NextResponse.json(
      { admin: toAuthenticatedPlatformAdminResponse(admin), accessToken, refreshToken },
      { status: 200 },
    )
  } catch (error) {
    if (error instanceof TooManyPlatformLoginAttemptsError) {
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
})
