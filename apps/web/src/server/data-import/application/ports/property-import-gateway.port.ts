import type { PropertyImportRequest } from '../../types/property-import'

export interface PropertyImportGateway {
  importProperty(request: PropertyImportRequest): Promise<string>
}
