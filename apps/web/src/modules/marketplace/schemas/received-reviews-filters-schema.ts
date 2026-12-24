import { z } from 'zod'

import { RECEIVED_REVIEW_FILTERS } from '@shared/contracts/reviews/review-moderation'

export const receivedReviewsFiltersSchema = z.object({
  filter: z.enum(RECEIVED_REVIEW_FILTERS).catch('all'),
  page: z.coerce.number().int().min(1).catch(1),
})
