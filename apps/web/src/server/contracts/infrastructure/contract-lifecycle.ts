import type { Prisma } from '@prisma/client'
import { formatCurrency } from '@shared/lib/utils/format'
import { adjustContractRentCharges } from '@server/financial/public/adjust-contract-rent-charges'
import {
  cancelContractChargesAfter,
  lastContractRentDueDate,
} from '@server/financial/public/contract-lifecycle-charges'
import { createSystemCharge } from '@server/financial/public/create-system-charge'
import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'
import { ContractLifecycleInvalidError } from '../domain/errors'
import type { ContractDataProtector } from '../application/ports/contract-data-protector.port'
import { computeRenewalDueDates } from '../domain/contract-billing'
import {
  assertAmendable,
  assertRenewable,
  assertTerminable,
  computeTerminationPenalty,
  toVersionSnapshot,
} from '../domain/contract-lifecycle-rules'
import type {
  ContractAmendment,
  ContractAmendmentKind,
  ContractLifecycleResult,
  ContractRenewal,
  ContractTermination,
  ContractVersionSnapshot,
  ContractWorkflowScope,
} from '../types/workflow'
import { recordContractAudit } from './contract-audit'
import { readContractAfterWrite, runManagedContractMutation } from './contract-write-transaction'
import { toDomainContract } from './prisma-contract.mapper'
import { releasePropertyAfterClosure } from './transition-contract'

function dateLabel(date: Date) {
  return date.toISOString().slice(0, 10).split('-').reverse().join('/')
}

async function recordVersion(
  tx: Prisma.TransactionClient,
  input: {
    scope: ContractWorkflowScope
    contractId: string
    kind: ContractAmendmentKind
    effectiveDate: Date
    reason: string | null
    before: ContractVersionSnapshot
    after: ContractVersionSnapshot
    penaltyAmount?: number | null
    documentId?: string | null
  },
): Promise<number> {
  const last = await tx.contractAmendment.aggregate({
    where: { tenantId: input.scope.tenantId, contractId: input.contractId },
    _max: { version: true },
  })
  const version = (last._max.version ?? 0) + 1
  await tx.contractAmendment.create({
    data: {
      tenantId: input.scope.tenantId,
      contractId: input.contractId,
      version,
      kind: input.kind,
      effectiveDate: input.effectiveDate,
      reason: input.reason,
      before: input.before,
      after: input.after,
      penaltyAmount: input.penaltyAmount ?? null,
      documentId: input.documentId ?? null,
      createdById: input.scope.actorId,
    },
  })
  return version
}

export function renewContract(
  protector: ContractDataProtector,
  contractId: string,
  scope: ContractWorkflowScope,
  renewal: ContractRenewal,
): Promise<ContractLifecycleResult> {
  return runManagedContractMutation(contractId, scope, async (tx, row) => {
    const current = toDomainContract(row, protector)
    assertRenewable(current, renewal)
    const amount = renewal.amount ?? current.amount
    const lastDue =
      (await lastContractRentDueDate(tx, { tenantId: scope.tenantId, contractId })) ??
      current.endDate
    const dueDates = computeRenewalDueDates(current.dueDay, lastDue, renewal.endDate)
    for (const dueDate of dueDates)
      await createSystemCharge(tx, {
        tenantId: scope.tenantId,
        contractId,
        description: null,
        type: 'RECEIVABLE',
        amount,
        dueDate,
        createdById: scope.actorId,
      })
    await tx.contract.update({
      where: { id: contractId, tenantId: scope.tenantId },
      data: { endDate: renewal.endDate, amount },
    })
    const after = toVersionSnapshot({ ...current, endDate: renewal.endDate, amount })
    const version = await recordVersion(tx, {
      scope,
      contractId,
      kind: 'RENEWAL',
      effectiveDate: renewal.endDate,
      reason: renewal.reason,
      before: toVersionSnapshot(current),
      after,
    })
    const reason = `Renovação até ${dateLabel(renewal.endDate)}${
      amount === current.amount ? '' : `, com aluguel de ${formatCurrency(amount, 'pt-BR')}`
    }.`
    await recordContractAudit(tx, {
      tenantId: scope.tenantId,
      contractId,
      actorUserId: scope.actorId,
      action: 'UPDATED',
      changedFields: amount === current.amount ? ['endDate'] : ['endDate', 'amount'],
      reason: renewal.reason ? `${reason} Motivo: ${renewal.reason}` : reason,
    })
    return {
      contract: await readContractAfterWrite(tx, contractId, scope.tenantId, protector),
      version,
      affectedCharges: dueDates.length,
      penaltyAmount: null,
      closureScheduled: false,
    }
  })
}

export function amendContract(
  protector: ContractDataProtector,
  contractId: string,
  scope: ContractWorkflowScope,
  amendment: ContractAmendment,
): Promise<ContractLifecycleResult> {
  return runManagedContractMutation(contractId, scope, async (tx, row) => {
    const current = toDomainContract(row, protector)
    assertAmendable(current, amendment)
    const changed: string[] = []
    const data: Prisma.ContractUpdateInput = {}
    let affectedCharges = 0
    const reason = `Aditivo: ${amendment.reason}`
    if (
      amendment.amount !== null &&
      amendment.amount !== current.amount &&
      amendment.effectiveFrom
    ) {
      affectedCharges = await adjustContractRentCharges(tx, {
        tenantId: scope.tenantId,
        contractId,
        effectiveFrom: amendment.effectiveFrom,
        amount: amendment.amount,
        actorId: scope.actorId,
        reason,
      })
      data.amount = amendment.amount
      changed.push('amount')
    }
    if (amendment.guaranteeType !== null && amendment.guaranteeType !== current.guaranteeType) {
      data.guaranteeType = amendment.guaranteeType
      changed.push('guaranteeType')
    }
    if (amendment.notes !== null && amendment.notes !== current.notes) {
      data.notes = amendment.notes
      changed.push('notes')
    }
    if (amendment.documentId) {
      const document = await tx.contractDocument.findFirst({
        where: { id: amendment.documentId, contractId },
        select: { id: true },
      })
      if (!document)
        throw new ContractLifecycleInvalidError('O documento do aditivo não pertence ao contrato.')
    }
    await tx.contract.update({ where: { id: contractId, tenantId: scope.tenantId }, data })
    const version = await recordVersion(tx, {
      scope,
      contractId,
      kind: 'AMENDMENT',
      effectiveDate: amendment.effectiveFrom ?? calendarDateInTimeZone(new Date()),
      reason: amendment.reason,
      before: toVersionSnapshot(current),
      after: toVersionSnapshot({
        ...current,
        amount: amendment.amount ?? current.amount,
        guaranteeType: amendment.guaranteeType ?? current.guaranteeType,
        notes: amendment.notes ?? current.notes,
      }),
      documentId: amendment.documentId,
    })
    await recordContractAudit(tx, {
      tenantId: scope.tenantId,
      contractId,
      actorUserId: scope.actorId,
      action: 'UPDATED',
      changedFields: changed,
      reason,
      documentId: amendment.documentId ?? undefined,
    })
    return {
      contract: await readContractAfterWrite(tx, contractId, scope.tenantId, protector),
      version,
      affectedCharges,
      penaltyAmount: null,
      closureScheduled: false,
    }
  })
}

/** Closes the contract on its exit date: status, property release and audit, in the caller's transaction. */
export async function closeContractAtExit(
  tx: Prisma.TransactionClient,
  input: {
    scope: ContractWorkflowScope
    contractId: string
    propertyId: string
    reason: string
    fromStatus: 'ACTIVE'
    closedAt: Date
  },
) {
  await tx.contract.update({
    where: { id: input.contractId, tenantId: input.scope.tenantId },
    data: {
      status: 'CLOSED',
      closedAt: input.closedAt,
      closedById: input.scope.actorId,
      closureReason: input.reason,
      scheduledExitDate: null,
    },
  })
  await releasePropertyAfterClosure(tx, input.propertyId, input.scope, input.contractId)
  await recordContractAudit(tx, {
    tenantId: input.scope.tenantId,
    contractId: input.contractId,
    actorUserId: input.scope.actorId,
    action: 'CLOSED',
    fromStatus: input.fromStatus,
    toStatus: 'CLOSED',
    reason: input.reason,
    changedFields: ['status'],
  })
}

export function terminateContract(
  protector: ContractDataProtector,
  contractId: string,
  scope: ContractWorkflowScope,
  termination: ContractTermination,
): Promise<ContractLifecycleResult> {
  return runManagedContractMutation(contractId, scope, async (tx, row) => {
    const current = toDomainContract(row, protector)
    assertTerminable(current, termination)
    const today = calendarDateInTimeZone(new Date())
    const closesNow = termination.exitDate <= today
    const penaltyAmount = computeTerminationPenalty({
      amount: current.amount,
      penaltyMonths: termination.penaltyMonths,
      startDate: current.startDate,
      endDate: current.endDate,
      exitDate: termination.exitDate,
    })
    const reason = `Distrato com saída em ${dateLabel(termination.exitDate)}. Motivo: ${termination.reason}`
    const affectedCharges = await cancelContractChargesAfter(tx, {
      tenantId: scope.tenantId,
      contractId,
      after: termination.exitDate,
      actorId: scope.actorId,
      reason,
    })
    if (penaltyAmount > 0 && termination.chargePenalty)
      await createSystemCharge(tx, {
        tenantId: scope.tenantId,
        contractId,
        description: 'Multa rescisória',
        type: 'RECEIVABLE',
        amount: penaltyAmount,
        dueDate: termination.exitDate > today ? termination.exitDate : today,
        createdById: scope.actorId,
      })
    const version = await recordVersion(tx, {
      scope,
      contractId,
      kind: 'TERMINATION',
      effectiveDate: termination.exitDate,
      reason: termination.reason,
      before: toVersionSnapshot(current),
      after: toVersionSnapshot({
        ...current,
        endDate: termination.exitDate,
        status: closesNow ? 'CLOSED' : current.status,
      }),
      penaltyAmount,
    })
    if (closesNow)
      await closeContractAtExit(tx, {
        scope,
        contractId,
        propertyId: row.propertyId,
        reason,
        fromStatus: 'ACTIVE',
        closedAt: termination.exitDate,
      })
    else {
      await tx.contract.update({
        where: { id: contractId, tenantId: scope.tenantId },
        data: { scheduledExitDate: termination.exitDate },
      })
      await recordContractAudit(tx, {
        tenantId: scope.tenantId,
        contractId,
        actorUserId: scope.actorId,
        action: 'UPDATED',
        changedFields: ['scheduledExitDate'],
        reason,
      })
    }
    return {
      contract: await readContractAfterWrite(tx, contractId, scope.tenantId, protector),
      version,
      affectedCharges,
      penaltyAmount,
      closureScheduled: !closesNow,
    }
  })
}
