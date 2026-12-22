import {
  calendarDateInTimeZone,
  calendarMonthInTimeZone,
} from '@shared/contracts/time/time-zone-calendar'

import { buildOwnerStatement } from '../../domain/owner-statement'
import type { GetOwnerStatementInput, OwnerStatement } from '../../types/owner-statement'
import { resolveOwnerStatementScope } from '../owner-statement-scope'
import type { OwnerStatementRepository } from '../ports/owner-statement-repository.port'

export class GetOwnerStatementUseCase {
  constructor(
    private readonly repository: OwnerStatementRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: GetOwnerStatementInput): Promise<OwnerStatement> {
    const scope = resolveOwnerStatementScope(input)
    const now = this.now()
    const month = input.month ?? calendarMonthInTimeZone(now)
    const source = await this.repository.findStatementSource(scope, month)

    return buildOwnerStatement(source, month, calendarDateInTimeZone(now))
  }
}
