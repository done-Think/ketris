import type {
  ReviewDisputeOutcome,
  ReviewNoticeOutcome,
  ReviewSubjectTypeValue,
  ReviewerTypeValue,
} from '@shared/contracts/reviews/review-moderation'

export interface ContractReviewOpenEvent {
  contractId: string
  userId: string
  userTenantId: string
  moment: 'PERIODIC' | 'CLOSING'
}

export interface ReviewReceivedNotice {
  reviewId: string
  score: number | null
}

export interface ReviewDisputeDecidedNotice {
  reviewId: string
  outcome: ReviewDisputeOutcome
}

export interface ReviewModeratedNotice {
  reviewId: string
  outcome: ReviewNoticeOutcome
}

export interface ReviewEventData {
  tenantId: string
  subjectType: ReviewSubjectTypeValue
  subjectBrokerId: string | null
  subjectName: string
  reviewerType: ReviewerTypeValue | null
  sourceContractId: string | null
  authorUserId: string | null
  authorTenantId: string | null
  invitationRecipientName: string | null
  invitationEmail: string | null
  disputeRequestedById: string | null
}

export interface ProposalEventData {
  tenantId: string
  propertyTitle: string
  responsibleId: string
  interestedName: string
  interestedEmail: string
}

export interface ContractEventData {
  tenantId: string
  agencyName: string
  propertyId: string
  propertyTitle: string
  responsibleId: string
  ownerId: string | null
  partyUserIds: string[]
}

export interface MaintenanceEventData {
  tenantId: string
  propertyTitle: string
  ticketTitle: string
  responsibleIds: string[]
  ownerId: string | null
  renterUserIds: string[]
}

export interface MaintenanceProviderEventData {
  tenantId: string
  providerName: string
}

export interface ReviewInvitationEventData {
  tenantId: string
  recipientUserId: string | null
  recipientName: string
  email: string | null
  brokerName: string
  agencyName: string
}

/** Reads what the notices of each event need, so the modules that raise events only send an id. */
export interface NotificationEventSource {
  proposal(id: string): Promise<ProposalEventData | null>
  contract(id: string): Promise<ContractEventData | null>
  maintenance(id: string): Promise<MaintenanceEventData | null>
  maintenanceProvider(id: string): Promise<MaintenanceProviderEventData | null>
  reviewInvitation(id: string): Promise<ReviewInvitationEventData | null>
  review(id: string): Promise<ReviewEventData | null>
}
