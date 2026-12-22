import 'server-only'

import { notificationEvents } from '@server/notifications/public/notify'
import { contractsContainer } from '@server/contracts/public/contracts-container'
import { reviewsContainer } from '@server/reviews/public/reviews-container'
import { randomUUID } from 'node:crypto'
import { ActOnMaintenanceTicketUseCase } from './application/use-cases/act-on-maintenance-ticket.use-case'
import { AddMaintenanceTicketNoteUseCase } from './application/use-cases/add-maintenance-ticket-note.use-case'
import { CompleteMaintenanceAttachmentUploadUseCase } from './application/use-cases/complete-maintenance-attachment-upload.use-case'
import { CreateMaintenanceProviderUseCase } from './application/use-cases/create-maintenance-provider.use-case'
import { CreateMaintenanceTicketUseCase } from './application/use-cases/create-maintenance-ticket.use-case'
import { DeleteMaintenanceTicketUseCase } from './application/use-cases/delete-maintenance-ticket.use-case'
import { GetMaintenanceAttachmentUseCase } from './application/use-cases/get-maintenance-attachment.use-case'
import { GetMaintenanceProviderReviewsUseCase } from './application/use-cases/get-maintenance-provider-reviews.use-case'
import { GetMaintenanceTicketUseCase } from './application/use-cases/get-maintenance-ticket.use-case'
import { GetMaintenanceTicketReviewUseCase } from './application/use-cases/get-maintenance-ticket-review.use-case'
import { ListMaintenanceOptionsUseCase } from './application/use-cases/list-maintenance-options.use-case'
import { ListMaintenanceProvidersUseCase } from './application/use-cases/list-maintenance-providers.use-case'
import { ListMaintenanceTicketActivitiesUseCase } from './application/use-cases/list-maintenance-ticket-activities.use-case'
import { ListMaintenanceTicketsUseCase } from './application/use-cases/list-maintenance-tickets.use-case'
import { PrepareMaintenanceAttachmentUploadUseCase } from './application/use-cases/prepare-maintenance-attachment-upload.use-case'
import { RateMaintenanceTicketUseCase } from './application/use-cases/rate-maintenance-ticket.use-case'
import { RegularizeMaintenanceLinksUseCase } from './application/use-cases/regularize-maintenance-links.use-case'
import { ResolveMaintenanceTicketUseCase } from './application/use-cases/resolve-maintenance-ticket.use-case'
import { UpdateMaintenanceProviderUseCase } from './application/use-cases/update-maintenance-provider.use-case'
import { UpdateMaintenanceTicketUseCase } from './application/use-cases/update-maintenance-ticket.use-case'
import { UpdateMaintenanceTicketReviewUseCase } from './application/use-cases/update-maintenance-ticket-review.use-case'
import { UploadMaintenanceTicketAttachmentUseCase } from './application/use-cases/upload-maintenance-ticket-attachment.use-case'
import type { MaintenanceProviderReviews } from './application/ports/maintenance-provider-reviews.port'
import type { MaintenanceTicketReviews } from './application/ports/maintenance-ticket-reviews.port'
import { MaintenanceReviewSource } from './application/maintenance-review-source'
import { ProviderLowRatingAlerts } from './application/provider-low-rating-alerts'
import { JoseMaintenanceUploadTickets } from './infrastructure/jose-maintenance-upload-tickets'
import { PrismaMaintenanceProviderRepository } from './infrastructure/prisma-maintenance-provider.repository'
import { PrismaMaintenanceTicketRepository } from './infrastructure/prisma-maintenance-ticket.repository'
import { S3MaintenanceAttachmentStorage } from './infrastructure/s3-maintenance-attachment-storage'
import { SharpImageSanitizer } from '@server/shared/images/sharp-image-sanitizer'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'

const maintenanceTicketRepository = new PrismaMaintenanceTicketRepository(
  (transaction, actor, input) =>
    contractsContainer.createContractPartyLinkUseCase(transaction).execute({
      actorTenantId: actor.actorTenantId,
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      contractId: input.contractId,
      partyId: input.partyId,
      userId: input.renterId,
    }),
)
const maintenanceProviderRepository = new PrismaMaintenanceProviderRepository()
const maintenanceAttachmentStorage = new S3MaintenanceAttachmentStorage()

const maintenanceUploadTickets = new JoseMaintenanceUploadTickets()
const maintenanceImageSanitizer = new SharpImageSanitizer()

const maintenanceEvents = {
  opened: (ticketId: string, actorId: string) =>
    notificationEvents.maintenanceChanged(ticketId, 'MAINTENANCE_OPENED', actorId),
  updated: (ticketId: string, actorId: string) =>
    notificationEvents.maintenanceChanged(ticketId, 'MAINTENANCE_UPDATED', actorId),
  completed: (ticketId: string, actorId: string) =>
    notificationEvents.maintenanceChanged(ticketId, 'MAINTENANCE_COMPLETED', actorId),
  providerRatedLow: (providerId: string, lowRatings: number) =>
    notificationEvents.maintenanceProviderLowRatings(providerId, lowRatings),
}

const maintenanceReviewSources = [new MaintenanceReviewSource(maintenanceTicketRepository)]
const getTicketReview = reviewsContainer.getSourceReviewUseCase(maintenanceReviewSources)
const createTicketReview = reviewsContainer.createReviewUseCase(maintenanceReviewSources)

const maintenanceTicketReviews: MaintenanceTicketReviews = {
  find: (actor, ticketId) =>
    getTicketReview.execute({ actor, source: { type: 'MAINTENANCE_TICKET', id: ticketId } }),
  create: ({ ticketId, ...review }) =>
    createTicketReview.execute({ ...review, source: { type: 'MAINTENANCE_TICKET', id: ticketId } }),
  update: (change) => reviewsContainer.updateReviewUseCase.execute(change),
}

const maintenanceProviderReviews: MaintenanceProviderReviews = {
  summaries: (actor, providerIds) =>
    reviewsContainer.getTenantReviewSummariesUseCase.execute({
      actor,
      subjectType: 'MAINTENANCE_PROVIDER',
      subjectIds: [...providerIds],
    }),
  comments: (actor, providerId) =>
    reviewsContainer.listReviewCommentsUseCase.execute({
      actor,
      subject: { type: 'MAINTENANCE_PROVIDER', id: providerId },
    }),
  averages: (tenantId, providerId) =>
    reviewsContainer.listSubjectReviewAveragesUseCase.execute({
      tenantId,
      subject: { type: 'MAINTENANCE_PROVIDER', id: providerId },
    }),
}

const providerLowRatingAlerts = new ProviderLowRatingAlerts(
  maintenanceProviderReviews,
  maintenanceEvents,
  failureReporter,
)

export const maintenanceContainer = {
  prepareMaintenanceAttachmentUploadUseCase: new PrepareMaintenanceAttachmentUploadUseCase(
    maintenanceTicketRepository,
    maintenanceAttachmentStorage,
    maintenanceUploadTickets,
    { generate: randomUUID },
  ),
  completeMaintenanceAttachmentUploadUseCase: new CompleteMaintenanceAttachmentUploadUseCase(
    maintenanceTicketRepository,
    maintenanceAttachmentStorage,
    maintenanceUploadTickets,
    maintenanceImageSanitizer,
  ),
  listMaintenanceProvidersUseCase: new ListMaintenanceProvidersUseCase(
    maintenanceProviderRepository,
    maintenanceTicketRepository,
    maintenanceProviderReviews,
  ),
  getMaintenanceProviderReviewsUseCase: new GetMaintenanceProviderReviewsUseCase(
    maintenanceProviderRepository,
    maintenanceProviderReviews,
  ),
  createMaintenanceProviderUseCase: new CreateMaintenanceProviderUseCase(
    maintenanceProviderRepository,
    maintenanceTicketRepository,
  ),
  updateMaintenanceProviderUseCase: new UpdateMaintenanceProviderUseCase(
    maintenanceProviderRepository,
  ),
  getMaintenanceAttachmentUseCase: new GetMaintenanceAttachmentUseCase(
    maintenanceTicketRepository,
    maintenanceAttachmentStorage,
  ),
  actOnMaintenanceTicketUseCase: new ActOnMaintenanceTicketUseCase(
    maintenanceTicketRepository,
    maintenanceEvents,
  ),
  listMaintenanceOptionsUseCase: new ListMaintenanceOptionsUseCase(maintenanceTicketRepository),
  regularizeMaintenanceLinksUseCase: new RegularizeMaintenanceLinksUseCase(
    maintenanceTicketRepository,
  ),
  createMaintenanceTicketUseCase: new CreateMaintenanceTicketUseCase(
    maintenanceTicketRepository,
    maintenanceEvents,
  ),
  listMaintenanceTicketsUseCase: new ListMaintenanceTicketsUseCase(maintenanceTicketRepository),
  getMaintenanceTicketUseCase: new GetMaintenanceTicketUseCase(maintenanceTicketRepository),
  getMaintenanceTicketReviewUseCase: new GetMaintenanceTicketReviewUseCase(
    maintenanceTicketRepository,
    maintenanceTicketReviews,
  ),
  rateMaintenanceTicketUseCase: new RateMaintenanceTicketUseCase(
    maintenanceTicketRepository,
    maintenanceTicketReviews,
    providerLowRatingAlerts,
  ),
  updateMaintenanceTicketReviewUseCase: new UpdateMaintenanceTicketReviewUseCase(
    maintenanceTicketRepository,
    maintenanceTicketReviews,
    providerLowRatingAlerts,
  ),
  updateMaintenanceTicketUseCase: new UpdateMaintenanceTicketUseCase(
    maintenanceTicketRepository,
    maintenanceEvents,
  ),
  deleteMaintenanceTicketUseCase: new DeleteMaintenanceTicketUseCase(maintenanceTicketRepository),
  resolveMaintenanceTicketUseCase: new ResolveMaintenanceTicketUseCase(
    maintenanceTicketRepository,
    maintenanceEvents,
  ),
  addMaintenanceTicketNoteUseCase: new AddMaintenanceTicketNoteUseCase(maintenanceTicketRepository),
  listMaintenanceTicketActivitiesUseCase: new ListMaintenanceTicketActivitiesUseCase(
    maintenanceTicketRepository,
  ),
  uploadMaintenanceTicketAttachmentUseCase: new UploadMaintenanceTicketAttachmentUseCase(
    maintenanceTicketRepository,
    maintenanceAttachmentStorage,
    maintenanceImageSanitizer,
  ),
}
