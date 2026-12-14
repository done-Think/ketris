import type { z } from 'zod'

import type { contactImportDataSchema } from '../schemas/contact-import.schema'

export type ContactImportData = z.infer<typeof contactImportDataSchema>
