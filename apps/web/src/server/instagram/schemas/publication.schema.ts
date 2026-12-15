import { z } from 'zod'
import { instagramPhotoCropsSchema } from '@shared/contracts/instagram/photo-crop-schema'

export const instagramPublicationSchema = z
  .object({
    caption: z.string().max(2200),
    imageUrls: z.array(z.string().min(1).max(2048)).min(1).max(20),
    imageCrops: instagramPhotoCropsSchema.default([]),
    requestId: z.string().uuid(),
  })
  .strict()

export const instagramRetrySchema = z.object({ requestId: z.string().uuid() }).strict()
