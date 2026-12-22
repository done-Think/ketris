import type { OwnerIncomeReportPdfInput } from '../../types/owner-income-report'

export interface OwnerIncomeReportPdfRenderer {
  render(input: OwnerIncomeReportPdfInput): Promise<Uint8Array>
}
