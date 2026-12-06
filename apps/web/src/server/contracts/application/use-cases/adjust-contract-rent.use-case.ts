import type { Mailer } from '@server/shared/email/mailer.port'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import { resolveContractManageScope } from '../../domain/contract-access-rules'
import type { AdjustContractRentInput } from '../../types/workflow'
import { notifyRentAdjustment } from '../notify-rent-adjustment'
import type { ContractWorkflowRepository } from '../ports/contract-workflow-repository.port'

export class AdjustContractRentUseCase {
  constructor(
    private readonly repository: ContractWorkflowRepository,
    private readonly mailer: Mailer,
    private readonly failures: FailureReporter,
  ) {}

  async execute(input: AdjustContractRentInput) {
    const scope = resolveContractManageScope(input.actorId, input.actorRole)
    const adjustment = {
      amount: input.amount,
      effectiveFrom: input.effectiveFrom,
      reason: input.reason?.trim() || null,
    }
    const result = await this.repository.adjustRent(
      input.contractId,
      { tenantId: input.actorTenantId, actorId: input.actorId, ...scope },
      adjustment,
    )
    const emailsNotSent = await notifyRentAdjustment(this.mailer, this.failures, {
      contract: result.contract,
      previousAmount: result.previousAmount,
      adjustment,
      locale: input.locale,
    })
    return {
      contract: result.contract,
      adjustedCharges: result.adjustedCharges,
      emailsNotSent,
    }
  }
}
