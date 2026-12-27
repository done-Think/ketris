import { defaultLocale, resolveLocale } from '@/i18n/routing'
import type { Mailer } from '@server/shared/email/mailer.port'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import type { NotificationKind, NotificationParams } from '../domain/notification-kind'
import type { NotificationRepository } from './ports/notification-repository.port'
import { buildNotificationEmail } from './notification-email'
import { notificationEmailLink } from './notification-link'

export interface NotifyInput {
  tenantId: string
  kind: NotificationKind
  recipientIds: string[]
  params: NotificationParams
  /** Locale-free dashboard path, e.g. `/dashboard/leads?leadId=abc`. */
  href: string | null
  /** The person who caused the event never needs to be told about it. */
  actorId?: string | null
  /** People without an account: they get the e-mail only, since there is no bell to show. */
  externalRecipients?: { name: string; email: string }[]
  ratingInvite?: boolean
}

export class NotificationService {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly mailer: Mailer,
    private readonly failures: FailureReporter,
  ) {}

  reportFailure(operation: string, error: unknown): void {
    this.failures.report({ module: 'notifications', operation, error })
  }

  /**
   * Creates the bell entry and sends the e-mail of each recipient who did not turn them off.
   * It never throws: a failed notice must not undo the action that caused it.
   */
  async notify(input: NotifyInput): Promise<void> {
    try {
      const ids = [...new Set(input.recipientIds)].filter((id) => id !== input.actorId)
      const external = input.externalRecipients ?? []
      if (ids.length === 0 && external.length === 0) return
      const [recipients, preferences] = await Promise.all([
        this.repository.findRecipients(input.tenantId, ids),
        this.repository.findPreferences(ids, input.kind),
      ])
      const channels = (id: string) => preferences.get(id) ?? { inApp: true, email: true }

      const bellEntries = recipients
        .filter((recipient) => channels(recipient.id).inApp)
        .map((recipient) => ({
          userId: recipient.id,
          kind: input.kind,
          params: input.params,
          href: input.href,
        }))
      if (bellEntries.length > 0) await this.repository.createMany(input.tenantId, bellEntries)

      const link = notificationEmailLink(input.href)
      const emailTargets = [
        ...recipients
          .filter((recipient) => channels(recipient.id).email)
          .map(({ name, email, locale }) => ({
            name,
            email,
            locale: resolveLocale(locale ?? undefined),
          })),
        ...external.map(({ name, email }) => ({ name, email, locale: defaultLocale })),
      ]
      await Promise.all(
        emailTargets.map(async (recipient) => {
          try {
            const email = await buildNotificationEmail({
              locale: recipient.locale,
              kind: input.kind,
              params: input.params,
              recipientName: recipient.name,
              link,
              ratingInvite: input.ratingInvite,
            })
            await this.mailer.send({ to: recipient.email, ...email })
          } catch (error) {
            this.failures.report({ module: 'notifications', operation: 'send_email', error })
          }
        }),
      )
    } catch (error) {
      this.failures.report({ module: 'notifications', operation: 'notify', error })
    }
  }
}
