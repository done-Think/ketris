import type { Prisma } from '@prisma/client'
import { recordChargeAudit } from '../infrastructure/charge-writes'

/** Latest due date among the rent still owed or paid; canceled charges do not count. */
export async function lastContractRentDueDate(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; contractId: string },
): Promise<Date | null> {
  const latest = await tx.charge.findFirst({
    where: {
      tenantId: input.tenantId,
      contractId: input.contractId,
      type: 'RECEIVABLE',
      status: { not: 'CANCELED' },
    },
    orderBy: { dueDate: 'desc' },
    select: { dueDate: true },
  })
  return latest?.dueDate ?? null
}

export interface CancelContractChargesInput {
  tenantId: string
  contractId: string
  /** Pending charges due strictly after this calendar date are canceled. */
  after: Date
  actorId: string
  reason: string
}

/**
 * Entry point for the contracts module when a contract ends before its term: the rent that would
 * fall due after the exit date stops being charged. Paid charges are left alone. It runs in the
 * caller's transaction.
 */
export async function cancelContractChargesAfter(
  tx: Prisma.TransactionClient,
  input: CancelContractChargesInput,
): Promise<number> {
  const charges = await tx.charge.findMany({
    where: {
      tenantId: input.tenantId,
      contractId: input.contractId,
      type: 'RECEIVABLE',
      status: 'PENDING',
      dueDate: { gt: input.after },
    },
    select: { id: true, code: true },
    orderBy: { dueDate: 'asc' },
  })
  const canceledAt = new Date()
  for (const charge of charges) {
    await tx.charge.update({
      where: { id: charge.id, tenantId: input.tenantId },
      data: {
        status: 'CANCELED',
        canceledAt,
        canceledById: input.actorId,
        cancellationReason: input.reason,
      },
    })
    await recordChargeAudit(tx, {
      tenantId: input.tenantId,
      chargeId: charge.id,
      chargeCode: charge.code,
      actorUserId: input.actorId,
      action: 'CANCELLED',
      changedFields: ['status'],
      fromStatus: 'PENDING',
      toStatus: 'CANCELED',
      reason: input.reason,
    })
  }
  return charges.length
}
