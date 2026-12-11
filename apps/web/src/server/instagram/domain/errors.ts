import { AppError } from '@server/shared/errors'
import type { FailureDetails } from '@server/shared/observability/failure-reporter.port'
import type { ApiErrorCode } from '@shared/types/api-error'
import type { InstagramProviderFailure } from '../types/instagram'

export class InstagramError extends AppError {
  readonly provider?: InstagramProviderFailure

  constructor(
    code: ApiErrorCode,
    message = 'Não foi possível concluir a operação no Instagram.',
    status = 400,
    provider?: InstagramProviderFailure,
  ) {
    super(message, { code, status })
    this.provider = provider
  }
}

export const instagramReconnectCodes: ApiErrorCode[] = [
  'INSTAGRAM_TOKEN_UNAVAILABLE',
  'INSTAGRAM_RECONNECT_REQUIRED',
]

export function isUserActionInstagramFailure(error: unknown) {
  return (
    error instanceof InstagramError &&
    (error.status < 500 || instagramReconnectCodes.includes(error.code))
  )
}

export function isTransientInstagramFailure(error: unknown) {
  return error instanceof InstagramError && error.provider?.transient === true
}

export function shouldReportInstagramFailure(error: unknown, recoversAutomatically: boolean) {
  if (!(error instanceof InstagramError)) return true
  return !recoversAutomatically && !isUserActionInstagramFailure(error)
}

const providerDetailKeys: [keyof InstagramProviderFailure, string][] = [
  ['status', 'providerStatus'],
  ['type', 'providerType'],
  ['code', 'providerCode'],
  ['subcode', 'providerSubcode'],
  ['transient', 'providerTransient'],
  ['network', 'providerNetwork'],
]

export function instagramFailureDetails(error: unknown): FailureDetails {
  if (!(error instanceof InstagramError) || !error.provider) return {}
  const details: FailureDetails = {}
  for (const [field, key] of providerDetailKeys) {
    const value = error.provider[field]
    if (value !== undefined) details[key] = value
  }
  return details
}
