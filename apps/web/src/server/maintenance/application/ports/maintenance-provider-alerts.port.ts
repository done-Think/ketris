import type { ProviderReviewChange } from '../../types/maintenance-review'

export interface MaintenanceProviderAlerts {
  reviewChanged(change: ProviderReviewChange): Promise<void>
}
