import { extractErrorMessage } from '@shared/utils/error-message'
import { useTranslations } from 'next-intl'
import { MaintenanceUploadValidationError } from '../utils/maintenance-file'

export function useMaintenanceErrorMessage() {
  const t = useTranslations('dashboard.maintenance.errors')
  return (error: unknown, fallback: string) =>
    error instanceof MaintenanceUploadValidationError
      ? t('attachmentInvalid')
      : extractErrorMessage(error, fallback, {
          MAINTENANCE_STORAGE_UNAVAILABLE: t('storageUnavailable'),
          MAINTENANCE_UPLOAD_EXPIRED: t('uploadExpired'),
          MAINTENANCE_UPLOAD_INVALID: t('uploadInvalid'),
          FORBIDDEN: t('forbidden'),
          UNAUTHORIZED: t('unauthorized'),
          CONFLICT: t('conflict'),
          VALIDATION_ERROR: t('validation'),
          MAINTENANCE_TICKET_NOT_FOUND: t('ticketNotFound'),
          MAINTENANCE_PROPERTY_NOT_FOUND: t('propertyNotFound'),
          MAINTENANCE_ATTACHMENT_VALIDATION_ERROR: t('attachmentInvalid'),
          MAINTENANCE_PROVIDER_NOT_FOUND: t('providerNotFound'),
          MAINTENANCE_PROVIDER_INACTIVE: t('providerInactive'),
          MAINTENANCE_PROVIDER_ALREADY_EXISTS: t('providerExists'),
          MAINTENANCE_REPLACEMENT_SAME_PROVIDER: t('replacementSameProvider'),
          REVIEW_NOT_ELIGIBLE: t('reviewNotEligible'),
          REVIEW_WINDOW_CLOSED: t('reviewWindowClosed'),
          REVIEW_EDIT_WINDOW_CLOSED: t('reviewEditWindowClosed'),
          REVIEW_ALREADY_EXISTS: t('reviewAlreadyExists'),
          REVIEW_NOT_FOUND: t('reviewNotFound'),
          REVIEW_INVALID_SCORE: t('validation'),
          REVIEW_CRITERIA_MISMATCH: t('validation'),
          REVIEW_COMMENT_TOO_LONG: t('validation'),
          RATE_LIMIT_EXCEEDED: t('reviewRateLimited'),
        })
}
