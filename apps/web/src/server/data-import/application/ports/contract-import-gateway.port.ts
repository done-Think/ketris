import type { ContractImportRequest } from '../../types/contract-import'

export interface ContractImportGateway {
  importContract(request: ContractImportRequest): Promise<string>
}
