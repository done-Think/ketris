import { z } from 'zod'

import { REVIEW_MODERATION_QUEUE_STATUSES } from '@shared/contracts/reviews/review-moderation'

export const reviewModerationFiltersSchema = z.object({
  tab: z.enum(REVIEW_MODERATION_QUEUE_STATUSES).catch('pending'),
  page: z.coerce.number().int().min(1).catch(1),
})
