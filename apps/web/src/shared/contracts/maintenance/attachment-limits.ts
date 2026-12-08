import {
  uploadedImageContentTypes,
  uploadedImageMaxBytes,
} from '@shared/contracts/images/uploaded-image-limits'

export const MAINTENANCE_ATTACHMENT_MAX_BYTES = uploadedImageMaxBytes
export const MAINTENANCE_ATTACHMENT_TYPES = uploadedImageContentTypes
export const MAINTENANCE_ATTACHMENT_UPLOAD_TTL_SECONDS = 600
export const MAINTENANCE_ATTACHMENT_DOWNLOAD_TTL_SECONDS = 60
