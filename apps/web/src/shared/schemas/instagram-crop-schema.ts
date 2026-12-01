import { z } from 'zod'
import { instagramMaxZoom } from '@shared/utils/instagram-crop'
export const instagramPhotoCropSchema = z
  .object({
    url: z.string().min(1).max(2048),
    x: z.number().finite().min(0).max(1),
    y: z.number().finite().min(0).max(1),
    zoom: z.number().finite().min(1).max(instagramMaxZoom),
  })
  .strict()
export const instagramPhotoCropsSchema = z.array(instagramPhotoCropSchema).max(20)
