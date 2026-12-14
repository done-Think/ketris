import type { z } from 'zod'

import type { propertyImportDataSchema } from '../schemas/property-import.schema'

export type PropertyImportData = z.infer<typeof propertyImportDataSchema>
