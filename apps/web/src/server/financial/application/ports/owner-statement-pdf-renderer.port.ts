import type { OwnerStatementPdfInput } from '../../types/owner-statement'

export interface OwnerStatementPdfRenderer {
  render(input: OwnerStatementPdfInput): Promise<Uint8Array>
}
