import { NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { ZodError } from 'zod'

import { AppError } from '@server/shared/errors'
import { describeFailure } from '@server/shared/observability/describe-failure'

import { RequestValidationError } from './parse-body'
import { resolveRequestLocale } from './request-locale'
import { validationMessage } from './validation-messages'

const MAX_REPORTED_CAUSES = 5

function causeSummary(cause: unknown, depth: number): Error | undefined {
  if (cause === undefined || depth >= MAX_REPORTED_CAUSES) return undefined
  const { name, code } = describeFailure(cause)
  const summary = new Error(code, {
    cause: cause instanceof Error ? causeSummary(cause.cause, depth + 1) : undefined,
  })
  summary.name = name
  summary.stack = `${name}: ${code}`
  return summary
}

function withoutCauseDetails(error: AppError): Error {
  const reported = new Error(error.message, { cause: causeSummary(error.cause, 0) })
  reported.name = error.name
  reported.stack = error.stack
  return Object.assign(reported, { code: error.code })
}

/**
 * Logs only the error name, code and stack frames. The error object and its message can carry
 * request data (e-mail, CPF, tokens), so they never reach the console or log drains (DTK-262).
 */
function logUnmappedError(error: unknown) {
  const { name, code } = describeFailure(error)
  const frames =
    error instanceof Error
      ? (error.stack ?? '')
          .split('\n')
          .filter((line) => line.trim().startsWith('at '))
          .slice(0, 10)
          .join('\n')
      : ''
  console.error(`[BFF] erro não mapeado: ${name} (code=${code})${frames ? `\n${frames}` : ''}`)
}

export function handleRouteError(error: unknown, request?: Request): NextResponse {
  if (error instanceof ZodError) {
    return handleRouteError(
      RequestValidationError.fromZod(error.issues, resolveRequestLocale(request)),
      request,
    )
  }
  if (error instanceof RequestValidationError) {
    const locale = resolveRequestLocale(request, error.locale)
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: validationMessage(locale, 'invalidRequest'),
          issues: error.localizedIssues(locale),
        },
      },
      { status: error.status },
    )
  }

  if (error instanceof AppError) {
    if (error.status >= 500) Sentry.captureException(withoutCauseDetails(error))
    return NextResponse.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status },
    )
  }

  logUnmappedError(error)
  Sentry.captureException(error)

  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: validationMessage(resolveRequestLocale(request), 'internalError'),
      },
    },
    { status: 500 },
  )
}

export function withErrorHandling<Args extends unknown[]>(
  handler: (...args: Args) => Promise<NextResponse>,
): (...args: Args) => Promise<NextResponse> {
  return async (...args: Args) => {
    try {
      return await handler(...args)
    } catch (error) {
      const request = args.find(
        (argument): argument is Args[number] & Request => argument instanceof Request,
      )
      return handleRouteError(error, request)
    }
  }
}
