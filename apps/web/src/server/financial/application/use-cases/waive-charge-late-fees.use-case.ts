import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import { withChargeState } from '../../domain/charge-late-fees'
import { lateFeeWaiverFields } from '../../domain/charge-workflow'
import { ChargeNotFoundError } from '../../domain/errors'
import type { Charge } from '../../types/charge-entity'
import type { WaiveChargeLateFeesInput } from '../../types/use-case-inputs'
import { assertCanAccessFinance } from '../assert-can-access-finance'
import type { ChargeRepository } from '../ports/charge-repository.port'

export class WaiveChargeLateFeesUseCase {
  constructor(
    private readonly chargeRepository: ChargeRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: WaiveChargeLateFeesInput): Promise<Charge> {
    assertCanAccessFinance(input.actorRole)

    const current = await this.chargeRepository.findById(input.actorTenantId, input.chargeId)
    if (!current) throw new ChargeNotFoundError()
    const today = calendarDateInTimeZone(this.now())
    const fields = lateFeeWaiverFields(current, input, today)

    const waived = await this.chargeRepository.waiveLateFees(current, fields, input.reason, {
      tenantId: input.actorTenantId,
      actorId: input.actorId,
    })

    return withChargeState(waived, today)
  }
}
