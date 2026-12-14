import type { z } from 'zod'

import type {
  contractImportDataSchema,
  contractImportRowSchema,
} from '../schemas/contract-import.schema'
import type { ImportActor } from './import-result'

export type ContractImportData = z.infer<typeof contractImportDataSchema>

export type ContractImportRow = z.infer<typeof contractImportRowSchema>

export interface ContractImportRequest extends ImportActor {
  propertyId: string
  contract: ContractImportData
}
