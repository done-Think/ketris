import type {
  DirectoryRatingSubject,
  PublicRating,
  PublicReviewSummary,
} from '../../types/directory'
import type { RatedSubjectRef } from '../../types/public-ratings'

export interface PublicRatings {
  ratingsOf(
    subjectType: DirectoryRatingSubject,
    subjects: RatedSubjectRef[],
  ): Promise<Map<string, PublicRating | null>>
  summaryOf(
    subjectType: DirectoryRatingSubject,
    subject: RatedSubjectRef,
  ): Promise<PublicReviewSummary | null>
}
