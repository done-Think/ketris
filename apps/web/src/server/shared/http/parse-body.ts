import type { NextRequest } from 'next/server'
import type { z, ZodTypeAny } from 'zod'
import type { ZodIssue } from 'zod'
import { defaultLocale } from '@/i18n/routing'
import type { AppLocale } from '@/i18n/types/locale.types'

import { AppError } from '@server/shared/errors'
import type { ApiErrorCode } from '@shared/types/api-error'
import type { RequestValidationIssue } from '../types/request-validation'
import { resolveRequestLocale } from './request-locale'
import { localizeValidationIssues, localizeZodIssues } from './validation-issues'
import { validationIssue, validationMessage } from './validation-messages'

export class RequestValidationError extends AppError {
  readonly issues: RequestValidationIssue[]
  readonly locale: AppLocale
  private readonly originalIssues: readonly RequestValidationIssue[]
  private readonly zodIssues?: readonly ZodIssue[]

  constructor(
    issues: RequestValidationIssue[],
    code: ApiErrorCode = 'VALIDATION_ERROR',
    locale: AppLocale = defaultLocale,
    zodIssues?: readonly ZodIssue[],
  ) {
    super(validationMessage(locale, 'invalidRequest'), { status: 400, code })
    this.locale = locale
    this.originalIssues = issues
    this.zodIssues = zodIssues
    this.issues = this.localizedIssues(locale)
  }

  static fromZod(issues: readonly ZodIssue[], locale: AppLocale = defaultLocale) {
    return new RequestValidationError([], 'VALIDATION_ERROR', locale, issues)
  }

  localizedIssues(locale: AppLocale): RequestValidationIssue[] {
    return this.zodIssues
      ? localizeZodIssues(this.zodIssues, locale)
      : localizeValidationIssues(this.originalIssues, locale)
  }
}

/** Upper bound for JSON request bodies. Uploads send only metadata here; files go to object storage. */
export const MAX_JSON_BODY_BYTES = 1024 * 1024

export class RequestBodyTooLargeError extends AppError {
  constructor() {
    super('Request body is too large.', { status: 413, code: 'PAYLOAD_TOO_LARGE' })
  }
}

async function readLimitedText(request: NextRequest): Promise<string> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_JSON_BODY_BYTES)
    throw new RequestBodyTooLargeError()
  const reader = request.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > MAX_JSON_BODY_BYTES) {
      await reader.cancel()
      throw new RequestBodyTooLargeError()
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

export async function parseJsonBody<T extends ZodTypeAny>(
  request: NextRequest,
  schema: T,
): Promise<z.infer<T>> {
  const locale = resolveRequestLocale(request)
  let raw: unknown

  const text = await readLimitedText(request)
  try {
    raw = JSON.parse(text)
  } catch {
    throw new RequestValidationError(
      [validationIssue('', 'invalidJson')],
      'MALFORMED_JSON_BODY',
      locale,
    )
  }

  const result = schema.safeParse(raw)

  if (!result.success) {
    throw RequestValidationError.fromZod(result.error.issues, locale)
  }

  return result.data
}
