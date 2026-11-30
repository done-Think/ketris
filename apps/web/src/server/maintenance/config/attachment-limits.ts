import {
  uploadedImageContentTypes,
  uploadedImageMaxBytes,
} from '@server/shared/config/uploaded-images'

export const MAINTENANCE_ATTACHMENT_MAX_BYTES = uploadedImageMaxBytes
export const MAINTENANCE_ATTACHMENT_TYPES = uploadedImageContentTypes
export const MAINTENANCE_ATTACHMENT_UPLOAD_TTL_SECONDS = 600
export const MAINTENANCE_ATTACHMENT_DOWNLOAD_TTL_SECONDS = 60
export const MAINTENANCE_SANITIZED_SOURCE_METADATA = 'sanitized-from-sha256'
