import type {
  NotificationKind,
  NotificationParams,
  NotificationPreference,
  NotificationRecipient,
  UserNotificationRecord,
} from '../../domain/notification-kind'

export interface NotificationRepository {
  findRecipients(tenantId: string, userIds: string[]): Promise<NotificationRecipient[]>
  findOwnerIds(tenantId: string): Promise<string[]>
  findUserIdsByEmail(tenantId: string, email: string): Promise<string[]>
  findPreferences(
    userIds: string[],
    kind: NotificationKind,
  ): Promise<Map<string, NotificationPreference>>
  createMany(
    tenantId: string,
    entries: {
      userId: string
      kind: NotificationKind
      params: NotificationParams
      href: string | null
    }[],
  ): Promise<void>
  listForUser(
    userId: string,
    limit: number,
  ): Promise<{ items: UserNotificationRecord[]; unreadCount: number }>
  markRead(userId: string, ids: string[] | 'all'): Promise<void>
  listPreferences(userId: string): Promise<NotificationPreference[]>
  savePreference(
    tenantId: string,
    userId: string,
    preference: NotificationPreference,
  ): Promise<void>
}
