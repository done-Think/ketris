import '@server/openapi/zod-extend'
import { z } from 'zod'

import { DIRECTORY_SORTS, DEFAULT_DIRECTORY_SORT } from '@shared/contracts/marketplace/directory'
import { REVIEW_SCORE_MAX, REVIEW_SCORE_MIN } from '@shared/contracts/reviews/review-limits'

export const DEFAULT_DIRECTORY_PAGE_SIZE = 12
export const MAX_DIRECTORY_PAGE_SIZE = 48

export const directoryQuerySchema = z
  .object({
    q: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_DIRECTORY_PAGE_SIZE)
      .default(DEFAULT_DIRECTORY_PAGE_SIZE),
    sort: z.enum(DIRECTORY_SORTS).default(DEFAULT_DIRECTORY_SORT).openapi({
      description:
        'recent: publicação mais recente primeiro. rating: maior nota primeiro (empate: mais avaliações). reviews: mais avaliações primeiro. Quem ainda não tem nota pública (menos de 3 avaliações) vai para o fim.',
    }),
    minRating: z.coerce
      .number()
      .min(REVIEW_SCORE_MIN)
      .max(REVIEW_SCORE_MAX)
      .optional()
      .openapi({ description: 'Só quem tem nota pública igual ou maior que este valor.' }),
  })
  .strict()
  .openapi('DirectoryQuery')

export const directoryPageFields = {
  totalCount: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
}

export const publicRatingSchema = z
  .object({ average: z.number(), count: z.number().int().nonnegative() })
  .openapi('PublicRating')

export const publicReviewSummarySchema = z
  .object({
    average: z.number(),
    count: z.number().int().nonnegative(),
    distribution: z.array(z.number().int().nonnegative()).length(5).openapi({
      description: 'Quantidade de avaliações por nota, de 5 a 1 estrelas.',
    }),
  })
  .openapi('PublicReviewSummary')
