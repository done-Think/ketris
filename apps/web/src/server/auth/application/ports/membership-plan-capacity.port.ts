export interface MembershipPlanCapacity {
  assertCanApproveMember(tenantId: string): Promise<void>
}
