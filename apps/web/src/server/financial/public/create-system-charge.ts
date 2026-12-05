import type { Prisma } from '@prisma/client'
import { ChargeContractNotFoundError } from '../domain/errors'
import { assertValidSystemCharge } from '../domain/system-charge'
import { insertCharge } from '../infrastructure/charge-writes'
import type { ChargeType } from '../types/charge'

export interface SystemChargeInput {
  tenantId: string
  contractId: string
  type: ChargeType
  amount: Prisma.Decimal | number
  dueDate: Date
  description: string | null
  createdById: string
}

/**
 * Entry point for other modules that create charges automatically (contract activation). It runs
 * inside the caller's transaction and applies the financial rules before writing.
 */
export async function createSystemCharge(tx: Prisma.TransactionClient, input: SystemChargeInput) {
  assertValidSystemCharge({ amount: input.amount.toString(), dueDate: input.dueDate })
  const contract = await tx.contract.findFirst({
    where: { id: input.contractId, tenantId: input.tenantId },
    select: { id: true },
  })
  if (!contract) throw new ChargeContractNotFoundError()
  return insertCharge(tx, {
    tenantId: input.tenantId,
    contractId: input.contractId,
    description: input.description,
    type: input.type,
    amount: input.amount,
    dueDate: input.dueDate,
    status: 'PENDING',
    createdById: input.createdById,
    actorType: 'SYSTEM',
  })
}
