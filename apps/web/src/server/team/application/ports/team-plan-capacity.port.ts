export interface TeamPlanCapacity {
  assertCanAddBroker(tenantId: string): Promise<void>
}
