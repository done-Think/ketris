export const notificationsQueryKeys = {
  all: ['notifications'] as const,
  list: (userId?: string) => ['notifications', 'list', userId] as const,
  preferences: (userId?: string) => ['notifications', 'preferences', userId] as const,
}
