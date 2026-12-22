import type { OwnerIncomeReportSource } from '../../types/owner-income-report'
import type { OwnerStatementScope } from '../../types/owner-statement'

export interface OwnerIncomeReportRepository {
  findIncomeReportSource(scope: OwnerStatementScope, year: number): Promise<OwnerIncomeReportSource>
}
