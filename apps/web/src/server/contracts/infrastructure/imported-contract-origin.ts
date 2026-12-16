import type { Prisma } from '@prisma/client'
import type { ImportedContractOrigin } from '../types/imported-contract'

export async function createImportedContractOrigin(
  tx: Prisma.TransactionClient,
  origin: ImportedContractOrigin,
): Promise<string> {
  const opportunity = await tx.opportunity.create({
    data: {
      tenantId: origin.tenantId,
      propertyId: origin.propertyId,
      responsibleId: origin.actorId,
      interestedName: origin.renter.name,
      interestedEmail: origin.renter.email,
      interestedPhone: origin.renter.phone,
      proposedValue: origin.amount,
      status: 'ACCEPTED',
      archivedAt: origin.importedAt,
      archivedById: origin.actorId,
      updatedById: origin.actorId,
    },
    select: { id: true },
  })
  return opportunity.id
}
