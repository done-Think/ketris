import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { OwnerStatementScope, OwnerStatementSource } from '../../types/owner-statement'

export interface OwnerStatementRepository {
  findStatementSource(
    scope: OwnerStatementScope,
    month: CalendarMonth,
  ): Promise<OwnerStatementSource>
}
