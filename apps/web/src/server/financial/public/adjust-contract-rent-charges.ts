import type { Prisma } from '@prisma/client'
import { ChargeInvalidSystemChargeError } from '../domain/errors'
import { assertValidSystemCharge } from '../domain/system-charge'
import { recordChargeAudit } from '../infrastructure/charge-writes'

export interface AdjustContractRentChargesInput {
  tenantId: string
  contractId: string
  /** Rent due on or after this calendar date gets the new amount. */
  effectiveFrom: Date
  amount: number
  actorId: string
  reason: string | null
}

/**
 * Entry point for the contracts module when the parties agree a rent adjustment. Only rent that is
 * still PENDING and due on or after the effective date changes; paid, canceled and earlier
 * charges keep the amount they were issued with. It runs in the caller's transaction.
 */
export async function adjustContractRentCharges(
  tx: Prisma.TransactionClient,
  input: AdjustContractRentChargesInput,
): Promise<number> {
  assertValidSystemCharge({ amount: input.amount.toFixed(2), dueDate: input.effectiveFrom })
  const charges = await tx.charge.findMany({
    where: {
      tenantId: input.tenantId,
      contractId: input.contractId,
      type: 'RECEIVABLE',
      status: 'PENDING',
      dueDate: { gte: input.effectiveFrom },
      amount: { not: input.amount },
    },
    select: { id: true, code: true, amount: true },
    orderBy: { dueDate: 'asc' },
  })
  if (charges.length > 1000) throw new ChargeInvalidSystemChargeError()
  for (const charge of charges) {
    await tx.charge.update({
      where: { id: charge.id, tenantId: input.tenantId },
      data: { amount: input.amount },
    })
    await recordChargeAudit(tx, {
      tenantId: input.tenantId,
      chargeId: charge.id,
      chargeCode: charge.code,
      actorUserId: input.actorId,
      action: 'UPDATED',
      changedFields: ['amount'],
      reason: input.reason,
      snapshot: { amount: { from: charge.amount.toFixed(2), to: input.amount.toFixed(2) } },
    })
  }
  return charges.length
}
