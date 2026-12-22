import { z } from 'zod'

import { DEFAULT_DIRECTORY_SORT, DIRECTORY_SORTS } from '@shared/contracts/marketplace/directory'

export const directoryRatingFiltersSchema = z.object({
  sort: z.enum(DIRECTORY_SORTS).catch(DEFAULT_DIRECTORY_SORT),
  minRating: z.coerce.number().int().min(1).max(5).nullable().catch(null),
})
