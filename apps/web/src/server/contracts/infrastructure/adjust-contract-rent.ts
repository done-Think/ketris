import { adjustContractRentCharges } from '@server/financial/public/adjust-contract-rent-charges'
import type { ContractDataProtector } from '../application/ports/contract-data-protector.port'
import { assertRentAdjustable } from '../domain/contract-workflow-rules'
import type {
  ContractRentAdjustment,
  ContractRentAdjustmentResult,
  ContractWorkflowScope,
} from '../types/workflow'
import { recordContractAudit } from './contract-audit'
import { readContractAfterWrite, runManagedContractMutation } from './contract-write-transaction'
import { toDomainContract } from './prisma-contract.mapper'

const money = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function auditReason(previous: number, adjustment: ContractRentAdjustment) {
  const date = adjustment.effectiveFrom.toISOString().slice(0, 10).split('-').reverse().join('/')
  const base = `Reajuste do aluguel de ${money(previous)} para ${money(adjustment.amount)}, com vigência em ${date}.`
  return adjustment.reason ? `${base} Motivo: ${adjustment.reason}` : base
}

export function adjustContractRent(
  protector: ContractDataProtector,
  contractId: string,
  scope: ContractWorkflowScope,
  adjustment: ContractRentAdjustment,
): Promise<ContractRentAdjustmentResult> {
  return runManagedContractMutation(contractId, scope, async (tx, row) => {
    const current = toDomainContract(row, protector)
    assertRentAdjustable(current, adjustment)
    const reason = auditReason(current.amount, adjustment)
    const adjustedCharges = await adjustContractRentCharges(tx, {
      tenantId: scope.tenantId,
      contractId,
      effectiveFrom: adjustment.effectiveFrom,
      amount: adjustment.amount,
      actorId: scope.actorId,
      reason,
    })
    await tx.contract.update({
      where: { id: contractId, tenantId: scope.tenantId },
      data: { amount: adjustment.amount },
    })
    await recordContractAudit(tx, {
      tenantId: scope.tenantId,
      contractId,
      actorUserId: scope.actorId,
      action: 'UPDATED',
      changedFields: ['amount'],
      reason,
    })
    return {
      contract: await readContractAfterWrite(tx, contractId, scope.tenantId, protector),
      previousAmount: current.amount,
      adjustedCharges,
    }
  })
}
