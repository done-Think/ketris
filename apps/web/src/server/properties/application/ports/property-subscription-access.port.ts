export interface PropertySubscriptionAccess {
  assertCanPublish(tenantId: string): Promise<void>
}
