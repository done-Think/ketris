import { platformContainer } from '../container'

export function assertTenantCanPublish(tenantId: string): Promise<void> {
  return platformContainer.subscriptionAccessGuard.assertCanPublish(tenantId)
}
