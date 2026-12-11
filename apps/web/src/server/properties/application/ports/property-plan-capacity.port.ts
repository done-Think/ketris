export interface PropertyPlanCapacity {
  assertCanAddProperty(tenantId: string): Promise<void>
}
