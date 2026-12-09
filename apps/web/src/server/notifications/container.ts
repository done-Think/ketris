import 'server-only'

import { SesMailer } from '@server/shared/email/ses-mailer'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'

import { NotificationEvents } from './application/notification-events'
import { NotificationService } from './application/notification-service'
import {
  ListNotificationPreferencesUseCase,
  ListNotificationsUseCase,
  MarkNotificationsReadUseCase,
  SaveNotificationPreferenceUseCase,
} from './application/use-cases/notification-center.use-cases'
import { PrismaNotificationEventSource } from './infrastructure/prisma-notification-event-source'
import { PrismaNotificationRepository } from './infrastructure/prisma-notification.repository'

const repository = new PrismaNotificationRepository()

export const notificationService = new NotificationService(
  repository,
  new SesMailer(),
  failureReporter,
)

export const notificationEvents = new NotificationEvents(
  new PrismaNotificationEventSource(),
  repository,
  notificationService,
)

export const notificationsContainer = {
  listNotificationsUseCase: new ListNotificationsUseCase(repository),
  markNotificationsReadUseCase: new MarkNotificationsReadUseCase(repository),
  listNotificationPreferencesUseCase: new ListNotificationPreferencesUseCase(repository),
  saveNotificationPreferenceUseCase: new SaveNotificationPreferenceUseCase(repository),
}
