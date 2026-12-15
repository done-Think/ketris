import type {
  AgencyOnboardingDismissalInput,
  AgencyOnboardingProgress,
  TenantAccountType,
} from '../../types/agency-onboarding'

export interface AgencyOnboardingRepository {
  findTenantAccountType(tenantId: string): Promise<TenantAccountType | null>
  getProgress(tenantId: string): Promise<AgencyOnboardingProgress>
  isDismissed(tenantId: string): Promise<boolean>
  dismiss(input: AgencyOnboardingDismissalInput): Promise<void>
}
