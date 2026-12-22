import { buildOwnerIncomeReport } from '../../domain/owner-income-report'
import { ownerIncomeReportFileName } from '../../domain/owner-income-report-export'
import type { GetOwnerIncomeReportInput } from '../../types/owner-income-report'
import type { OwnerStatementFile } from '../../types/owner-statement'
import { resolveOwnerStatementScope } from '../owner-statement-scope'
import type { OwnerIncomeReportPdfRenderer } from '../ports/owner-income-report-pdf-renderer.port'
import type { OwnerIncomeReportRepository } from '../ports/owner-income-report-repository.port'

export class ExportOwnerIncomeReportUseCase {
  constructor(
    private readonly repository: OwnerIncomeReportRepository,
    private readonly renderer: OwnerIncomeReportPdfRenderer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: GetOwnerIncomeReportInput): Promise<OwnerStatementFile> {
    const scope = resolveOwnerStatementScope(input)
    const source = await this.repository.findIncomeReportSource(scope, input.year)
    const report = buildOwnerIncomeReport(source, input.year)

    return {
      fileName: ownerIncomeReportFileName(input.year),
      contentType: 'application/pdf',
      content: await this.renderer.render({
        report,
        locale: input.locale,
        generatedAt: this.now(),
      }),
    }
  }
}
