import type { NewImportedContract } from '../../types/contract-entity'

export interface ImportedContractRepository {
  createActive(input: NewImportedContract): Promise<string>
}
