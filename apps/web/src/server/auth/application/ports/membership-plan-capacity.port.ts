export interface MembershipPlanCapacity {
  assertCanAddBroker(tenantId: string): Promise<void>
}
