import axios from 'axios'
import { getApiErrorCode } from '@shared/utils/error-message'
import type { ApiErrorCode } from '@shared/types/api-error'
import type { SchemaMessageTranslator } from '@shared/types'
import type { TranslationKey } from '@/i18n/types/messages.types'

const codes = [
  'CONFLICT',
  'CONTRACT_EDITING_LOCKED',
  'CONTRACT_TRANSITION_NOT_ALLOWED',
  'CONTRACT_LIFECYCLE_NOT_ALLOWED',
  'CONTRACT_LIFECYCLE_INVALID',
  'INSPECTION_NOT_FOUND',
  'INSPECTION_CONTRACT_STATUS',
  'INSPECTION_COMPLETED',
  'INSPECTION_ALREADY_EXISTS',
  'INSPECTION_ENTRY_REQUIRED',
  'INSPECTION_NOT_COMPLETED',
  'INSPECTION_ALREADY_ACKNOWLEDGED',
  'INSPECTION_ITEM_INVALID',
  'INSPECTION_EMPTY',
  'INSPECTION_PHOTO_REQUIRED',
  'INSPECTION_TOO_MANY_ITEMS',
  'INSPECTION_TOO_MANY_PHOTOS',
  'INSPECTION_PHOTO_INVALID',
  'INSPECTION_PHOTO_TOO_LARGE',
  'INSPECTION_COMMENT_REQUIRED',
  'INSPECTION_STORAGE_UNAVAILABLE',
  'CONTRACT_RENT_ADJUSTMENT_NOT_ALLOWED',
  'CONTRACT_RENT_ADJUSTMENT_INVALID',
  'CONTRACT_PROPERTY_HAS_ACTIVE_CONTRACT',
  'CONTRACT_DOCUMENT_NOT_FOUND',
  'CONTRACT_DOCUMENT_OUTDATED',
  'CONTRACT_TEMPLATE_INCOMPLETE',
  'CONTRACT_EVIDENCE_REQUIRED',
  'CONTRACT_DOCUMENT_INVALID',
  'CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE',
  'CONTRACT_UPLOAD_EXPIRED',
  'CONTRACT_UPLOAD_INVALID',
  'CONTRACT_PARTY_ALREADY_SIGNED',
  'CONTRACT_RENTER_USER_NOT_FOUND',
  'CONTRACT_LANDLORD_USER_NOT_FOUND',
  'CONTRACT_OPPORTUNITY_ALREADY_HAS_CONTRACT',
  'CONTRACT_OPPORTUNITY_NOT_ACCEPTED',
  'REVIEW_ALREADY_EXISTS',
  'REVIEW_WINDOW_CLOSED',
  'REVIEW_EDIT_WINDOW_CLOSED',
  'REVIEW_LOCKED_BY_MODERATION',
  'REVIEW_NOT_ELIGIBLE',
  'REVIEW_NOT_FOUND',
  'RATE_LIMIT_EXCEEDED',
  'FORBIDDEN',
  'UNAUTHORIZED',
] as const satisfies readonly TranslationKey<'contracts.errors'>[]

const translationKeys = new Map<ApiErrorCode, (typeof codes)[number]>(
  codes.map((code) => [code, code]),
)

export function contractError(
  error: unknown,
  t: SchemaMessageTranslator<TranslationKey<'contracts.errors'>>,
) {
  const code = getApiErrorCode(error)
  const key = code ? translationKeys.get(code) : undefined
  return t(key ?? 'generic')
}

export function isContractNotFound(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 404
}
