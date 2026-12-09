export const faceCheckQueryKeys = {
  candidate: (tenantId: string | undefined, actorKey: readonly string[]) =>
    ['face_check', 'candidate', tenantId, ...actorKey] as const,
  properties: (tenantId: string | undefined, actorKey: readonly string[]) =>
    ['face_check', 'properties', tenantId, ...actorKey] as const,
  dashboardNotifications: (tenantId: string | undefined, actorKey: readonly string[]) =>
    ['dashboard', 'face-check-notifications', tenantId, ...actorKey] as const,
}
