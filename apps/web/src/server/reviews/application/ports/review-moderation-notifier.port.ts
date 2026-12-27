import type {
  ReviewDisputeDecidedEvent,
  ReviewModeratedEvent,
  ReviewReceivedEvent,
} from '../../types/review-moderation'

export interface ReviewModerationNotifier {
  reviewReceived(event: ReviewReceivedEvent): Promise<void>
  disputeDecided(event: ReviewDisputeDecidedEvent): Promise<void>
  reviewModerated(event: ReviewModeratedEvent): Promise<void>
}
