import { ApiError } from '../services/api-error'
import { captureIssueMessageKeys, errorMessageCodes } from '../config/error-messages'

export function extractErrorCode(error: unknown) {
  const code = error instanceof ApiError ? error.code : 'UNKNOWN'
  return errorMessageCodes.find((messageCode) => messageCode === code)
}

export function extractCaptureIssue(error: ApiError) {
  return captureIssueMessageKeys.find((issue) => issue === error.reason)
}
