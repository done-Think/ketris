export interface PropertyPlanCapacity {
  assertCanAddProperty(tenantId: string): Promise<void>
  assertCanPublishProperty(tenantId: string): Promise<void>
}
