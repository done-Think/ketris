import '@server/openapi/zod-extend'
import { z } from 'zod'

import { locales } from '@/i18n/routing'

export const saveOwnLocaleRequestSchema = z
  .object({
    locale: z.enum(locales).openapi({ example: 'pt-BR' }),
  })
  .strict()
  .openapi('SaveOwnLocaleRequest')
