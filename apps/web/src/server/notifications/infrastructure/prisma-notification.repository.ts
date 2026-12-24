import { prisma } from '@server/db/prisma'

import type { NotificationRepository } from '../application/ports/notification-repository.port'
import type {
  NotificationKind,
  NotificationParams,
  NotificationPreference,
  UserNotificationRecord,
} from '../domain/notification-kind'

function toParams(value: unknown): NotificationParams {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  )
}

export class PrismaNotificationRepository implements NotificationRepository {
  async findRecipients(tenantId: string, userIds: string[]) {
    if (userIds.length === 0) return []
    return prisma.user.findMany({
      where: { tenantId, id: { in: userIds }, active: true },
      select: { id: true, name: true, email: true, locale: true },
    })
  }

  async findOwnerIds(tenantId: string) {
    const rows = await prisma.user.findMany({
      where: { tenantId, role: 'OWNER', active: true },
      select: { id: true },
    })
    return rows.map((row) => row.id)
  }

  async findUserIdsByEmail(tenantId: string, email: string) {
    const rows = await prisma.user.findMany({
      where: { tenantId, active: true, email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    })
    return rows.map((row) => row.id)
  }

  async findPreferences(userIds: string[], kind: NotificationKind) {
    const rows = await prisma.notificationPreference.findMany({
      where: { userId: { in: userIds }, kind },
      select: { userId: true, kind: true, inApp: true, email: true },
    })
    return new Map<string, NotificationPreference>(
      rows.map((row) => [row.userId, { kind: row.kind, inApp: row.inApp, email: row.email }]),
    )
  }

  async createMany(
    tenantId: string,
    entries: {
      userId: string
      kind: NotificationKind
      params: NotificationParams
      href: string | null
    }[],
  ) {
    if (entries.length === 0) return
    await prisma.userNotification.createMany({
      data: entries.map((entry) => ({ tenantId, ...entry })),
    })
  }

  async listForUser(userId: string, limit: number) {
    const [rows, unreadCount] = await Promise.all([
      prisma.userNotification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.userNotification.count({ where: { userId, readAt: null } }),
    ])
    const items: UserNotificationRecord[] = rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      params: toParams(row.params),
      href: row.href,
      readAt: row.readAt,
      createdAt: row.createdAt,
    }))
    return { items, unreadCount }
  }

  async markRead(userId: string, ids: string[] | 'all') {
    await prisma.userNotification.updateMany({
      where: { userId, readAt: null, ...(ids === 'all' ? {} : { id: { in: ids } }) },
      data: { readAt: new Date() },
    })
  }

  async listPreferences(userId: string) {
    const rows = await prisma.notificationPreference.findMany({
      where: { userId },
      select: { kind: true, inApp: true, email: true },
    })
    return rows
  }

  async savePreference(tenantId: string, userId: string, preference: NotificationPreference) {
    await prisma.notificationPreference.upsert({
      where: { userId_kind: { userId, kind: preference.kind } },
      create: { tenantId, userId, ...preference },
      update: { inApp: preference.inApp, email: preference.email },
    })
  }
}
