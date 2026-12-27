import type { ReviewInvitationChange } from '../../types/review-invitation'
import type { ReviewInvitationRepository } from '../ports/review-invitation-repository.port'

export class CancelVisitReviewInvitationUseCase {
  constructor(private readonly repository: ReviewInvitationRepository) {}

  execute(change: ReviewInvitationChange): Promise<boolean> {
    return this.repository.cancel(change)
  }
}
