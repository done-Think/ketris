import { hasExpiredTrial } from '../domain/tenant-account'
import { platformContainer } from '../container'
import type { TenantAccess, TenantTrial } from '../types/tenant-trial'

export { SubscriptionOverdueError, TrialExpiredError } from '../domain/errors'

export function isTrialExpired(trial: TenantTrial, now: Date): boolean {
  return hasExpiredTrial(trial, now)
}

export function getTenantAccess(tenantId: string): Promise<TenantAccess> {
  return platformContainer.getTenantAccessUseCase.execute({ actorTenantId: tenantId })
}
