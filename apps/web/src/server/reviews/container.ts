import 'server-only'

import type { ReviewSourceGateway } from './application/ports/review-source-gateway.port'
import { CreateReviewUseCase } from './application/use-cases/create-review.use-case'
import { GetSourceReviewUseCase } from './application/use-cases/get-source-review.use-case'
import { GetPublicReviewRatingsUseCase } from './application/use-cases/get-public-review-ratings.use-case'
import { GetTenantReviewSummariesUseCase } from './application/use-cases/get-tenant-review-summaries.use-case'
import { GetTenantReviewRatingsUseCase } from './application/use-cases/get-tenant-review-ratings.use-case'
import { ListSubjectReviewAveragesUseCase } from './application/use-cases/list-subject-review-averages.use-case'
import { ListReviewCommentsUseCase } from './application/use-cases/list-review-comments.use-case'
import { UpdateReviewUseCase } from './application/use-cases/update-review.use-case'
import { PrismaReviewRepository } from './infrastructure/prisma-review.repository'
import { RateLimitReviewAttemptLimiter } from './infrastructure/rate-limit-review-attempt-limiter'

const repository = new PrismaReviewRepository()
const limiter = new RateLimitReviewAttemptLimiter()

export const reviewsContainer = {
  createReviewUseCase: (sources: readonly ReviewSourceGateway[]) =>
    new CreateReviewUseCase(repository, sources, limiter),
  getSourceReviewUseCase: (sources: readonly ReviewSourceGateway[]) =>
    new GetSourceReviewUseCase(repository, sources),
  updateReviewUseCase: new UpdateReviewUseCase(repository, limiter),
  getTenantReviewRatingsUseCase: new GetTenantReviewRatingsUseCase(repository),
  getTenantReviewSummariesUseCase: new GetTenantReviewSummariesUseCase(repository),
  getPublicReviewRatingsUseCase: new GetPublicReviewRatingsUseCase(repository),
  listReviewCommentsUseCase: new ListReviewCommentsUseCase(repository),
  listSubjectReviewAveragesUseCase: new ListSubjectReviewAveragesUseCase(repository),
}
