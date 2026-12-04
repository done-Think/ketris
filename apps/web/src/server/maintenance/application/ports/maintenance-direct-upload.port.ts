import type { SanitizedImage } from '@server/shared/types/uploaded-image'
import type {
  MaintenanceUploadDescriptor,
  MaintenanceUploadedObject,
  MaintenanceUploadLocation,
} from '../../types/maintenance-upload'

export interface MaintenanceDirectUploadStorage {
  uploadLocation(
    key: string,
    descriptor: MaintenanceUploadDescriptor,
  ): Promise<MaintenanceUploadLocation>
  inspect(key: string): Promise<MaintenanceUploadedObject>
  read(key: string): Promise<Uint8Array>
  store(key: string, image: SanitizedImage): Promise<void>
  remove(key: string): Promise<void>
}
export interface MaintenanceUploadTickets {
  issue(descriptor: MaintenanceUploadDescriptor): Promise<string>
  verify(token: string): Promise<MaintenanceUploadDescriptor>
}

export interface MaintenanceUploadIds {
  generate(): string
}
