import { contractsContainer } from '../container'
import type { ImportActiveContractInput } from '../types/use-case-inputs'

export function importActiveContract(input: ImportActiveContractInput): Promise<string> {
  return contractsContainer.importActiveContractUseCase.execute(input)
}
