import type { ContractTemplateDocument } from '../../domain/contract-template'

export interface ContractPdfRenderer {
  render(document: ContractTemplateDocument): Promise<Uint8Array>
}
