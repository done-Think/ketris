import { prisma } from '@server/db/prisma'
import type { ContractWorkflowRepository } from '../application/ports/contract-workflow-repository.port'
import type { ContractDataProtector } from '../application/ports/contract-data-protector.port'
import type { ContractEditData, ContractTransition, ContractWorkflowScope } from '../types/workflow'
import type { ContractReadScope } from '../types/contract-entity'
import type {
  ContractAmendment,
  ContractExpiryNoticeDue,
  ContractRenewal,
  ContractRentAdjustment,
  ContractTermination,
  ContractVersionEntry,
  ContractVersionSnapshot,
} from '../types/workflow'
import { currentExpiryNoticeDays } from '../domain/contract-lifecycle-rules'
import {
  amendContract,
  closeContractAtExit,
  renewContract,
  terminateContract,
} from './contract-lifecycle'
import { runManagedContractMutation } from './contract-write-transaction'
import { ContractNotFoundError } from '../domain/errors'
import { editContract } from './edit-contract'
import { transitionContract } from './transition-contract'
import { adjustContractRent } from './adjust-contract-rent'
import { contractReadWhere } from './contract-query'
import { toContractActor } from './prisma-contract.mapper'

export class PrismaContractWorkflowRepository implements ContractWorkflowRepository {
  constructor(private readonly protector: ContractDataProtector) {}

  edit(contractId: string, scope: ContractWorkflowScope, data: ContractEditData) {
    return editContract(this.protector, contractId, scope, data)
  }

  transition(contractId: string, scope: ContractWorkflowScope, transition: ContractTransition) {
    return transitionContract(this.protector, contractId, scope, transition)
  }

  adjustRent(contractId: string, scope: ContractWorkflowScope, adjustment: ContractRentAdjustment) {
    return adjustContractRent(this.protector, contractId, scope, adjustment)
  }

  renew(contractId: string, scope: ContractWorkflowScope, renewal: ContractRenewal) {
    return renewContract(this.protector, contractId, scope, renewal)
  }

  amend(contractId: string, scope: ContractWorkflowScope, amendment: ContractAmendment) {
    return amendContract(this.protector, contractId, scope, amendment)
  }

  terminate(contractId: string, scope: ContractWorkflowScope, termination: ContractTermination) {
    return terminateContract(this.protector, contractId, scope, termination)
  }

  async versions(contractId: string, scope: ContractReadScope): Promise<ContractVersionEntry[]> {
    const contract = await prisma.contract.findFirst({
      where: { id: contractId, ...contractReadWhere(scope) },
      select: { id: true, tenantId: true },
    })
    if (!contract) throw new ContractNotFoundError()
    const rows = await prisma.contractAmendment.findMany({
      where: { contractId, tenantId: contract.tenantId },
      orderBy: { version: 'desc' },
      include: { createdBy: { select: { id: true, name: true } } },
    })
    return rows.map((row) => ({
      id: row.id,
      version: row.version,
      kind: row.kind,
      effectiveDate: row.effectiveDate,
      reason: row.reason,
      // Written by this module with the shape of the snapshot type.
      before: row.before as ContractVersionSnapshot,
      after: row.after as ContractVersionSnapshot,
      penaltyAmount: row.penaltyAmount ? row.penaltyAmount.toNumber() : null,
      documentId: row.documentId,
      actor: toContractActor(row.createdBy),
      createdAt: row.createdAt,
    }))
  }

  async closeScheduledExits(today: Date) {
    const due = await prisma.contract.findMany({
      where: { status: 'ACTIVE', scheduledExitDate: { lte: today } },
      select: { id: true, tenantId: true, propertyId: true, scheduledExitDate: true },
    })
    let closed = 0
    for (const contract of due) {
      const termination = await prisma.contractAmendment.findFirst({
        where: { contractId: contract.id, kind: 'TERMINATION' },
        orderBy: { version: 'desc' },
        select: { createdById: true, reason: true },
      })
      if (!termination?.createdById || !contract.scheduledExitDate) continue
      const scope = { tenantId: contract.tenantId, actorId: termination.createdById }
      await runManagedContractMutation(contract.id, scope, async (tx, row) => {
        if (row.status !== 'ACTIVE') return
        await closeContractAtExit(tx, {
          scope,
          contractId: contract.id,
          propertyId: contract.propertyId,
          reason: `Distrato com saída em ${contract.scheduledExitDate?.toISOString().slice(0, 10)}. Motivo: ${termination.reason ?? ''}`,
          fromStatus: 'ACTIVE',
          closedAt: contract.scheduledExitDate ?? today,
        })
        closed += 1
      })
    }
    return closed
  }

  /** `today` is a calendar date at UTC midnight. */
  async expiryNoticesDue(today: Date): Promise<ContractExpiryNoticeDue[]> {
    const horizon = new Date(today.getTime() + 90 * 86_400_000)
    const rows = await prisma.contract.findMany({
      where: { status: 'ACTIVE', endDate: { gte: today, lte: horizon } },
      select: { id: true, tenantId: true, endDate: true },
      orderBy: { endDate: 'asc' },
    })
    const due: ContractExpiryNoticeDue[] = []
    for (const row of rows) {
      const daysBefore = currentExpiryNoticeDays(row.endDate, today)
      if (daysBefore === null) continue
      const sent = await prisma.contractExpiryNotice.findFirst({
        where: { contractId: row.id, endDate: row.endDate, daysBefore },
        select: { id: true },
      })
      if (!sent)
        due.push({ tenantId: row.tenantId, contractId: row.id, endDate: row.endDate, daysBefore })
    }
    return due
  }

  async markExpiryNoticeSent(notice: ContractExpiryNoticeDue) {
    const created = await prisma.contractExpiryNotice.createMany({
      data: [
        {
          tenantId: notice.tenantId,
          contractId: notice.contractId,
          endDate: notice.endDate,
          daysBefore: notice.daysBefore,
        },
      ],
      skipDuplicates: true,
    })
    return created.count > 0
  }

  history(contractId: string, scope: ContractReadScope, page: number, pageSize: number) {
    return prisma.$transaction(
      async (tx) => {
        const contract = await tx.contract.findFirst({
          where: { id: contractId, ...contractReadWhere(scope) },
          select: { id: true, tenantId: true },
        })
        if (!contract) throw new ContractNotFoundError()
        const where = { contractId, tenantId: contract.tenantId }
        const rows = await tx.contractAuditEvent.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: pageSize,
          skip: (page - 1) * pageSize,
          include: { actor: { select: { id: true, name: true } } },
        })
        const totalCount = await tx.contractAuditEvent.count({ where })
        return {
          items: rows.map((row) => ({
            id: row.id,
            action: row.action,
            actor: toContractActor(row.actor),
            actorType: row.actorType,
            changedFields: row.changedFields,
            fromStatus: row.fromStatus,
            toStatus: row.toStatus,
            reason: row.reason,
            documentId: row.documentId,
            createdAt: row.createdAt,
          })),
          totalCount,
          page,
          pageSize,
        }
      },
      { isolationLevel: 'RepeatableRead' },
    )
  }
}
