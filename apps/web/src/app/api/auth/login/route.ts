import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { authContainer } from '@server/auth/container'
import { toAuthenticatedUserResponse } from '@server/auth/application/user-response'
import { loginRequestSchema } from '@server/auth/schemas/login.schema'
import { parseJsonBody, withErrorHandling } from '@server/shared/http'
import {
  EmailNotVerifiedError,
  TenantBlockedError,
  TenantSelectionRequiredError,
  TooManyLoginAttemptsError,
} from '@server/auth/domain/errors'
import { startEmailVerification } from '@server/auth/application/start-email-verification'
import { defaultLocale } from '@/i18n/routing'

export const POST = withErrorHandling(async (request: NextRequest) => {
  const body = await parseJsonBody(request, loginRequestSchema)

  try {
    const { user, accessToken, refreshToken } = await authContainer.loginUseCase.execute(body)
    return NextResponse.json(
      { user: toAuthenticatedUserResponse(user), accessToken, refreshToken },
      { status: 200 },
    )
  } catch (error) {
    if (error instanceof EmailNotVerifiedError && error.verification) {
      return NextResponse.json(
        await startEmailVerification(
          { ...error.verification, locale: body.locale ?? defaultLocale },
          authContainer.requestSignupVerificationUseCase,
        ),
      )
    }
    if (error instanceof TenantBlockedError) {
      const contactToken = await authContainer.blockedContactTokenService.issue(error.userId)
      return NextResponse.json({ outcome: 'ACCOUNT_BLOCKED', contactToken })
    }
    if (error instanceof TenantSelectionRequiredError) {
      return NextResponse.json({ outcome: 'SELECT_TENANT', tenants: error.tenants })
    }
    if (error instanceof TooManyLoginAttemptsError) {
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
