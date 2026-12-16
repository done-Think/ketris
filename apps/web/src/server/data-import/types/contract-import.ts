import type { z } from 'zod'

import type { contractImportDataSchema } from '../schemas/contract-import.schema'

export type ContractImportData = z.infer<typeof contractImportDataSchema>
