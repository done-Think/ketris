import type {
  MaintenanceProviderChanges,
  MaintenanceProviderFilters,
  MaintenanceProviderRecord,
  MaintenanceProvidersPage,
} from '../../types/maintenance-provider'
import type { MaintenanceProviderCandidate } from '../../types/maintenance-review'
import type { MaintenanceActor, MaintenanceProvider } from '../../types/maintenance-ticket'

export interface MaintenanceProviderRepository {
  list(tenantId: string, filters: MaintenanceProviderFilters): Promise<MaintenanceProvidersPage>
  listCandidates(
    tenantId: string,
    filters: MaintenanceProviderFilters,
  ): Promise<MaintenanceProviderCandidate[]>
  findMany(tenantId: string, ids: readonly string[]): Promise<MaintenanceProviderRecord[]>
  find(tenantId: string, id: string): Promise<MaintenanceProviderRecord | null>
  create(
    actor: MaintenanceActor,
    tenantId: string,
    provider: MaintenanceProvider,
  ): Promise<MaintenanceProviderRecord>
  update(
    actor: MaintenanceActor,
    providerId: string,
    changes: MaintenanceProviderChanges,
  ): Promise<MaintenanceProviderRecord>
}
