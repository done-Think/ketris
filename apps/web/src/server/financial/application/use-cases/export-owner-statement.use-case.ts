import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import { buildOwnerStatement } from '../../domain/owner-statement'
import { ownerStatementFileName, ownerStatementToCsv } from '../../domain/owner-statement-export'
import type { ExportOwnerStatementInput, OwnerStatementFile } from '../../types/owner-statement'
import { resolveOwnerStatementScope } from '../owner-statement-scope'
import type { OwnerStatementPdfRenderer } from '../ports/owner-statement-pdf-renderer.port'
import type { OwnerStatementRepository } from '../ports/owner-statement-repository.port'

export class ExportOwnerStatementUseCase {
  constructor(
    private readonly repository: OwnerStatementRepository,
    private readonly renderer: OwnerStatementPdfRenderer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: ExportOwnerStatementInput): Promise<OwnerStatementFile> {
    const scope = resolveOwnerStatementScope(input)
    const now = this.now()
    const source = await this.repository.findStatementSource(scope, input.month)
    const statement = buildOwnerStatement(source, input.month, calendarDateInTimeZone(now))
    const fileName = ownerStatementFileName(input.month, input.format)

    if (input.format === 'csv')
      return {
        fileName,
        contentType: 'text/csv; charset=utf-8',
        content: ownerStatementToCsv(statement, input.locale),
      }

    return {
      fileName,
      contentType: 'application/pdf',
      content: await this.renderer.render({ statement, locale: input.locale, generatedAt: now }),
    }
  }
}
