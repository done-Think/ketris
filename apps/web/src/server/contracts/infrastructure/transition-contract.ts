import type { ContractDataProtector } from '../application/ports/contract-data-protector.port'
import type { ContractTransition, ContractWorkflowScope } from '../types/workflow'
import { propertyStatusOnClosure } from '../domain/contract-activation-rules'
import { assertContractTransition } from '../domain/contract-workflow-rules'
import { readContractAfterWrite, runManagedContractMutation } from './contract-write-transaction'
import { toDomainContract } from './prisma-contract.mapper'
import { recordContractAudit } from './contract-audit'
import { recordPropertyFieldHistory } from '@server/properties/infrastructure/record-property-history'

export function transitionContract(
  protector: ContractDataProtector,
  contractId: string,
  scope: ContractWorkflowScope,
  transition: ContractTransition,
) {
  return runManagedContractMutation(contractId, scope, async (tx, contract) => {
    const target = transition.action === 'CANCEL' ? 'CANCELED' : 'CLOSED'
    if (contract.status === target) return toDomainContract(contract, protector)
    assertContractTransition(contract.status, transition.action)
    const timestamp = new Date()
    await tx.contract.update({
      where: { id: contractId, tenantId: scope.tenantId },
      data: {
        status: target,
        ...(transition.action === 'CANCEL'
          ? {
              canceledAt: timestamp,
              canceledById: scope.actorId,
              cancellationReason: transition.reason,
            }
          : {
              closedAt: timestamp,
              closedById: scope.actorId,
              closureReason: transition.reason,
            }),
      },
    })
    if (transition.action === 'CLOSE') {
      const others = await tx.contract.count({
        where: {
          tenantId: scope.tenantId,
          propertyId: contract.propertyId,
          id: { not: contractId },
          status: 'ACTIVE',
        },
      })
      if (!others) {
        await tx.$queryRaw`SELECT id FROM properties WHERE id = ${contract.propertyId} AND "tenantId" = ${scope.tenantId} FOR UPDATE`
        const property = await tx.property.findFirst({
          where: { id: contract.propertyId, tenantId: scope.tenantId },
          select: { purpose: true, status: true },
        })
        const nextStatus = propertyStatusOnClosure(property, {
          hasOtherActiveContracts: others > 0,
        })
        if (property && nextStatus) {
          await tx.property.update({
            where: { id: contract.propertyId, tenantId: scope.tenantId },
            data: { status: nextStatus, updatedById: scope.actorId },
          })
          await recordPropertyFieldHistory(tx, {
            tenantId: scope.tenantId,
            propertyId: contract.propertyId,
            actorId: scope.actorId,
            action: 'STATUS_CHANGED',
            changes: [{ field: 'status', before: property.status, after: nextStatus }],
          })
        }
      }
    }
    await recordContractAudit(tx, {
      tenantId: scope.tenantId,
      contractId,
      actorUserId: scope.actorId,
      action: transition.action === 'CANCEL' ? 'CANCELLED' : 'CLOSED',
      fromStatus: contract.status,
      toStatus: target,
      reason: transition.reason,
      changedFields: ['status'],
    })
    return readContractAfterWrite(tx, contractId, scope.tenantId, protector)
  })
}
