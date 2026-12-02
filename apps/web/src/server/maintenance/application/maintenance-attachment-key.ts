import { sanitizeUploadFilename } from '@server/shared/storage/sanitize-filename'
import type { SanitizedImage } from '@server/shared/types/uploaded-image'
import type { MaintenanceUploadDescriptor } from '../types/maintenance-upload'

export function maintenanceAttachmentKey(descriptor: MaintenanceUploadDescriptor) {
  return `maintenance/${descriptor.tenantId}/${descriptor.uploadId}-${sanitizeUploadFilename(descriptor.filename)}`
}

export function maintenanceSanitizedAttachmentKey(
  descriptor: MaintenanceUploadDescriptor,
  image: SanitizedImage,
) {
  return `maintenance/${descriptor.tenantId}/clean/${descriptor.uploadId}-${sanitizeUploadFilename(image.filename)}`
}
