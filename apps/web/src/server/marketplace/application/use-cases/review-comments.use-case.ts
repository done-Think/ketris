import {
  AgencyProfileNotFoundError,
  BrokerProfileNotFoundError,
  ReviewCommentNotFoundError,
} from '../../domain/errors'
import type {
  ProfileReviewCommentsInput,
  PublicReviewCommentsPage,
  ReviewCommentReport,
  ReviewCommentSubject,
} from '../../types/review-comments'
import type { AgencyProfileRepository } from '../ports/agency-profile-repository.port'
import type { BrokerProfileRepository } from '../ports/broker-profile-repository.port'
import type { PublicReviewComments } from '../ports/public-review-comments.port'

export class ListAgencyReviewCommentsUseCase {
  constructor(
    private readonly agencies: AgencyProfileRepository,
    private readonly comments: PublicReviewComments,
  ) {}

  async execute(input: ProfileReviewCommentsInput): Promise<PublicReviewCommentsPage> {
    const profile = await this.agencies.findPublishedById(input.id)
    if (!profile) throw new AgencyProfileNotFoundError()

    return this.comments.commentsOf('AGENCY', { id: profile.id, tenantId: profile.id }, input)
  }
}

export class ListBrokerReviewCommentsUseCase {
  constructor(
    private readonly brokers: BrokerProfileRepository,
    private readonly comments: PublicReviewComments,
  ) {}

  async execute(input: ProfileReviewCommentsInput): Promise<PublicReviewCommentsPage> {
    const profile = await this.brokers.findPublishedById(input.id)
    if (!profile) throw new BrokerProfileNotFoundError()

    return this.comments.commentsOf('BROKER', { id: profile.id, tenantId: profile.tenantId }, input)
  }
}

export class ReportReviewCommentUseCase {
  constructor(
    private readonly agencies: AgencyProfileRepository,
    private readonly brokers: BrokerProfileRepository,
    private readonly comments: PublicReviewComments,
  ) {}

  async execute(report: ReviewCommentReport): Promise<void> {
    const subject = await this.comments.subjectOf(report.reviewId)
    if (!subject || !(await this.isPublished(subject))) throw new ReviewCommentNotFoundError()

    await this.comments.report(report)
  }

  private async isPublished(subject: ReviewCommentSubject): Promise<boolean> {
    if (subject.type === 'AGENCY')
      return (await this.agencies.findPublishedById(subject.tenantId)) !== null
    const broker = await this.brokers.findPublishedById(subject.id)
    return broker !== null && broker.tenantId === subject.tenantId
  }
}
