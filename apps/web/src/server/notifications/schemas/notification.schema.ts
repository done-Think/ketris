import '@server/openapi/zod-extend'
import { z } from 'zod'

import { notificationKinds } from '../domain/notification-kind'

export const notificationKindSchema = z.enum(notificationKinds).openapi('NotificationKind')

export const notificationItemSchema = z
  .object({
    id: z.string(),
    kind: notificationKindSchema,
    params: z.record(z.string(), z.string()),
    href: z.string().nullable(),
    read: z.boolean(),
    createdAt: z.string().datetime(),
  })
  .openapi('NotificationItem')

export const notificationsResponseSchema = z
  .object({ items: z.array(notificationItemSchema), unreadCount: z.number().int().nonnegative() })
  .openapi('NotificationsResponse')

export const markNotificationsReadRequestSchema = z
  .object({ ids: z.union([z.literal('all'), z.array(z.string().min(1)).min(1).max(100)]) })
  .strict()
  .openapi('MarkNotificationsReadRequest')

export const notificationPreferenceSchema = z
  .object({ kind: notificationKindSchema, inApp: z.boolean(), email: z.boolean() })
  .strict()
  .openapi('NotificationPreference')

export const notificationPreferencesResponseSchema = z
  .object({ items: z.array(notificationPreferenceSchema) })
  .openapi('NotificationPreferencesResponse')
