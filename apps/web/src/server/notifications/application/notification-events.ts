import { RECEIVED_REVIEWS_FILTER_PARAM } from '@shared/contracts/reviews/review-moderation'

import type { NotificationKind } from '../domain/notification-kind'
import type {
  ContractReviewOpenEvent,
  NotificationEventSource,
  ReviewDisputeDecidedNotice,
  ReviewEventData,
  ReviewModeratedNotice,
  ReviewReceivedNotice,
} from './ports/notification-event-source.port'
import type { NotificationRepository } from './ports/notification-repository.port'
import type { NotificationService } from './notification-service'

export type ProposalResponseOutcome = 'accepted' | 'rejected' | 'moreInformation'

const REVIEW_PROFILE_HREF = {
  AGENCY: '/dashboard/public-profile/agency',
  BROKER: '/dashboard/public-profile',
} as const

function reviewSubjectParam(data: ReviewEventData): string {
  return data.subjectType === 'BROKER' ? 'broker' : 'agency'
}

function reviewProfileHref(data: ReviewEventData): string {
  return data.subjectType === 'BROKER' ? REVIEW_PROFILE_HREF.BROKER : REVIEW_PROFILE_HREF.AGENCY
}

function disputeDecidedHref(data: ReviewEventData): string {
  const profile =
    data.subjectType === 'BROKER' && data.disputeRequestedById === data.subjectBrokerId
      ? REVIEW_PROFILE_HREF.BROKER
      : REVIEW_PROFILE_HREF.AGENCY
  return `${profile}?${new URLSearchParams({ [RECEIVED_REVIEWS_FILTER_PARAM]: 'disputed' })}`
}

function authorReviewHref(data: ReviewEventData): string | null {
  return data.sourceContractId
    ? `/dashboard/contracts/${encodeURIComponent(data.sourceContractId)}`
    : null
}

/**
 * The events that raise notices. The modules where they happen only send an id: who is told,
 * with what text and through which channel is decided here. Never throws.
 */
export class NotificationEvents {
  constructor(
    private readonly source: NotificationEventSource,
    private readonly repository: NotificationRepository,
    private readonly service: NotificationService,
  ) {}

  async proposalReceived(proposalId: string): Promise<void> {
    const data = await this.guard(() => this.source.proposal(proposalId))
    if (!data) return
    const owners = await this.guard(() => this.repository.findOwnerIds(data.tenantId))
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'PROPOSAL_RECEIVED',
      recipientIds: [data.responsibleId, ...(owners ?? [])],
      params: { contact: data.interestedName, property: data.propertyTitle },
      href: `/dashboard/proposals?proposalId=${encodeURIComponent(proposalId)}`,
    })
  }

  async proposalAnswered(
    proposalId: string,
    outcome: ProposalResponseOutcome,
    actorId: string | null,
  ): Promise<void> {
    const data = await this.guard(() => this.source.proposal(proposalId))
    if (!data) return
    // The interested person usually has no account: the e-mail goes to the address they left.
    const accountIds = await this.guard(() =>
      this.repository.findUserIdsByEmail(data.tenantId, data.interestedEmail),
    )
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'PROPOSAL_ANSWERED',
      recipientIds: accountIds ?? [],
      externalRecipients: accountIds?.length
        ? []
        : [{ name: data.interestedName, email: data.interestedEmail }],
      params: { property: data.propertyTitle, outcome },
      href: null,
      actorId,
    })
  }

  async contractChanged(
    contractId: string,
    kind: Extract<NotificationKind, 'CONTRACT_READY_TO_SIGN' | 'CONTRACT_ACTIVATED'>,
    actorId: string | null,
  ): Promise<void> {
    const data = await this.guard(() => this.source.contract(contractId))
    if (!data) return
    const owners = await this.guard(() => this.repository.findOwnerIds(data.tenantId))
    await this.service.notify({
      tenantId: data.tenantId,
      kind,
      recipientIds: [
        ...data.partyUserIds,
        data.responsibleId,
        ...(data.ownerId ? [data.ownerId] : []),
        ...(owners ?? []),
      ],
      params: { property: data.propertyTitle },
      href: `/dashboard/contracts/${encodeURIComponent(contractId)}`,
      actorId,
    })
  }

  async contractExpiring(contractId: string, daysLeft: number): Promise<void> {
    const data = await this.guard(() => this.source.contract(contractId))
    if (!data) return
    const owners = await this.guard(() => this.repository.findOwnerIds(data.tenantId))
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'CONTRACT_EXPIRING',
      recipientIds: [
        ...data.partyUserIds,
        data.responsibleId,
        ...(data.ownerId ? [data.ownerId] : []),
        ...(owners ?? []),
      ],
      params: { property: data.propertyTitle, days: String(daysLeft) },
      href: `/dashboard/contracts/${encodeURIComponent(contractId)}`,
      actorId: null,
    })
  }

  async contractReviewOpen(event: ContractReviewOpenEvent): Promise<void> {
    const data = await this.guard(() => this.source.contract(event.contractId))
    if (!data) return
    await this.service.notify({
      tenantId: event.userTenantId,
      kind: 'CONTRACT_REVIEW_OPEN',
      recipientIds: [event.userId],
      params: {
        agency: data.agencyName,
        property: data.propertyTitle,
        moment: event.moment === 'CLOSING' ? 'closing' : 'periodic',
      },
      href: `/dashboard/contracts/${encodeURIComponent(event.contractId)}`,
      actorId: null,
    })
  }

  async maintenanceChanged(
    ticketId: string,
    kind: Extract<
      NotificationKind,
      'MAINTENANCE_OPENED' | 'MAINTENANCE_UPDATED' | 'MAINTENANCE_COMPLETED'
    >,
    actorId: string | null,
  ): Promise<void> {
    const data = await this.guard(() => this.source.maintenance(ticketId))
    if (!data) return
    const owners = await this.guard(() => this.repository.findOwnerIds(data.tenantId))
    await this.service.notify({
      tenantId: data.tenantId,
      kind,
      recipientIds: [
        ...data.responsibleIds,
        ...(owners ?? []),
        ...(data.ownerId ? [data.ownerId] : []),
        ...data.renterUserIds,
      ],
      params: { property: data.propertyTitle, ticket: data.ticketTitle },
      href: '/dashboard/maintenance',
      actorId,
    })
  }

  async maintenanceProviderLowRatings(providerId: string, lowRatings: number): Promise<void> {
    const data = await this.guard(() => this.source.maintenanceProvider(providerId))
    if (!data) return
    const owners = await this.guard(() => this.repository.findOwnerIds(data.tenantId))
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'MAINTENANCE_PROVIDER_LOW_RATINGS',
      recipientIds: owners ?? [],
      params: { provider: data.providerName, count: String(lowRatings) },
      href: '/dashboard/maintenance',
      actorId: null,
    })
  }

  async reviewInvitation(invitationId: string, token: string): Promise<void> {
    const data = await this.guard(() => this.source.reviewInvitation(invitationId))
    if (!data?.email) return
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'REVIEW_INVITATION',
      recipientIds: data.recipientUserId ? [data.recipientUserId] : [],
      externalRecipients: data.recipientUserId
        ? []
        : [{ name: data.recipientName, email: data.email }],
      params: { broker: data.brokerName, agency: data.agencyName },
      href: `/visit-review/${encodeURIComponent(token)}`,
      actorId: null,
      ratingInvite: true,
    })
  }

  async reviewReceived(notice: ReviewReceivedNotice): Promise<void> {
    const data = await this.guard(() => this.source.review(notice.reviewId))
    if (!data || data.subjectType === 'MAINTENANCE_PROVIDER') return
    const recipientIds =
      data.subjectType === 'AGENCY'
        ? await this.guard(() => this.repository.findOwnerIds(data.tenantId))
        : data.subjectBrokerId
          ? [data.subjectBrokerId]
          : []
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'REVIEW_RECEIVED',
      recipientIds: recipientIds ?? [],
      params: {
        score: notice.score === null ? '' : String(notice.score),
        reviewerType: data.reviewerType?.toLowerCase() ?? 'other',
        subject: reviewSubjectParam(data),
      },
      href: reviewProfileHref(data),
      actorId: null,
    })
  }

  async reviewDisputeDecided(notice: ReviewDisputeDecidedNotice): Promise<void> {
    const data = await this.guard(() => this.source.review(notice.reviewId))
    if (!data?.disputeRequestedById) return
    await this.service.notify({
      tenantId: data.tenantId,
      kind: 'REVIEW_DISPUTE_DECIDED',
      recipientIds: [data.disputeRequestedById],
      params: { outcome: notice.outcome.toLowerCase(), subject: reviewSubjectParam(data) },
      href: disputeDecidedHref(data),
      actorId: null,
    })
  }

  async reviewModerated(notice: ReviewModeratedNotice): Promise<void> {
    const data = await this.guard(() => this.source.review(notice.reviewId))
    if (!data) return
    const account =
      data.authorUserId && data.authorTenantId
        ? { id: data.authorUserId, tenantId: data.authorTenantId }
        : null
    await this.service.notify({
      tenantId: account?.tenantId ?? data.tenantId,
      kind: 'REVIEW_MODERATED',
      recipientIds: account ? [account.id] : [],
      externalRecipients:
        !account && data.invitationEmail
          ? [{ name: data.invitationRecipientName ?? '', email: data.invitationEmail }]
          : [],
      params: {
        outcome: notice.outcome,
        subject: reviewSubjectParam(data),
        target: data.subjectName,
      },
      href: authorReviewHref(data),
      actorId: null,
    })
  }

  private async guard<T>(read: () => Promise<T>): Promise<T | null> {
    try {
      return await read()
    } catch (error) {
      this.service.reportFailure('read_event', error)
      return null
    }
  }
}
