import type { NotificationPreference } from '../../domain/notification-kind'
import { notificationKinds } from '../../domain/notification-kind'
import type { NotificationRepository } from '../ports/notification-repository.port'

const LIST_LIMIT = 30

export class ListNotificationsUseCase {
  constructor(private readonly repository: NotificationRepository) {}

  execute(input: { actorId: string }) {
    return this.repository.listForUser(input.actorId, LIST_LIMIT)
  }
}

export class MarkNotificationsReadUseCase {
  constructor(private readonly repository: NotificationRepository) {}

  execute(input: { actorId: string; ids: string[] | 'all' }) {
    return this.repository.markRead(input.actorId, input.ids)
  }
}

export class ListNotificationPreferencesUseCase {
  constructor(private readonly repository: NotificationRepository) {}

  /** Every kind is listed, with both channels on when the person never changed it. */
  async execute(input: { actorId: string }): Promise<NotificationPreference[]> {
    const saved = new Map(
      (await this.repository.listPreferences(input.actorId)).map((item) => [item.kind, item]),
    )
    return notificationKinds.map((kind) => saved.get(kind) ?? { kind, inApp: true, email: true })
  }
}

export class SaveNotificationPreferenceUseCase {
  constructor(private readonly repository: NotificationRepository) {}

  execute(input: { actorId: string; actorTenantId: string; preference: NotificationPreference }) {
    return this.repository.savePreference(input.actorTenantId, input.actorId, input.preference)
  }
}
