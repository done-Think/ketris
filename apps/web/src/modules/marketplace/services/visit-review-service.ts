import { BaseService } from '@shared/lib/api/base-service'

import type { InvitationReview, InvitationReviewRequest } from '../types/visit-review'

export class VisitReviewService extends BaseService {
  private path(token: string) {
    return `/reviews/invitations/${encodeURIComponent(token)}`
  }

  get(token: string): Promise<InvitationReview> {
    return this.http.get<InvitationReview>(this.path(token))
  }

  submit(token: string, payload: InvitationReviewRequest): Promise<InvitationReview> {
    return this.http.post<InvitationReview>(this.path(token), payload)
  }

  update(token: string, payload: InvitationReviewRequest): Promise<InvitationReview> {
    return this.http.patch<InvitationReview>(this.path(token), payload)
  }
}

export const visitReviewService = new VisitReviewService()
