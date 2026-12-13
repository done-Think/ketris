import { randomUUID } from 'node:crypto'

import { prisma } from '@server/db/prisma'
import { createSystemCharge } from '@server/financial/public/create-system-charge'
import { recordPropertyFieldHistory } from '@server/properties/public/property-history'
import type { ContractDataProtector } from '../application/ports/contract-data-protector.port'
import type { ImportedContractRepository } from '../application/ports/imported-contract-repository.port'
import {
  assertPropertyFreeForActivation,
  importedContractActivatedAt,
  planContractActivation,
} from '../domain/contract-activation-rules'
import { ContractPropertyNotFoundError } from '../domain/errors'
import type { NewContractParty, NewImportedContract } from '../types/contract-entity'
import { recordContractAudit } from './contract-audit'
import { createImportedContractOrigin } from './imported-contract-origin'
import { nextContractCode } from './next-contract-code'

export class PrismaImportedContractRepository implements ImportedContractRepository {
  constructor(private readonly protector: ContractDataProtector) {}

  createActive(input: NewImportedContract): Promise<string> {
    return prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM properties WHERE id = ${input.propertyId} AND "tenantId" = ${input.tenantId} FOR UPDATE`
      if (locked.length === 0) throw new ContractPropertyNotFoundError()
      const property = await tx.property.findFirstOrThrow({
        where: { id: input.propertyId, tenantId: input.tenantId },
        select: { purpose: true, status: true },
      })
      assertPropertyFreeForActivation({
        otherActiveContracts: await tx.contract.count({
          where: { tenantId: input.tenantId, propertyId: input.propertyId, status: 'ACTIVE' },
        }),
      })
      const now = new Date()
      const sourceOpportunityId = await createImportedContractOrigin(tx, {
        tenantId: input.tenantId,
        actorId: input.actorId,
        propertyId: input.propertyId,
        amount: input.amount,
        renter: input.tenant,
        importedAt: now,
      })
      const contract = await tx.contract.create({
        data: {
          tenantId: input.tenantId,
          propertyId: input.propertyId,
          sourceOpportunityId,
          code: await nextContractCode(tx, input.tenantId),
          createdById: input.actorId,
          type: input.type,
          amount: input.amount,
          dueDay: input.dueDay,
          startDate: input.startDate,
          endDate: input.endDate,
          adjustmentIndex: input.adjustmentIndex,
          guaranteeType: input.guaranteeType,
          notes: input.notes,
          status: 'ACTIVE',
          activatedAt: importedContractActivatedAt(input.startDate, now),
          activatedById: input.actorId,
          parties: {
            create: importedContractParties(input).map((party) => {
              const id = randomUUID()
              return {
                id,
                role: party.role,
                name: party.name,
                cpf: this.protector.encryptCpf(party.cpf, {
                  tenantId: input.tenantId,
                  partyId: id,
                }),
                email: party.email,
                phone: party.phone,
              }
            }),
          },
        },
        select: { id: true },
      })
      const plan = planContractActivation(input, property, now)
      await tx.property.update({
        where: { id: input.propertyId, tenantId: input.tenantId },
        data: { status: plan.propertyStatus, updatedById: input.actorId },
      })
      await recordPropertyFieldHistory(tx, {
        tenantId: input.tenantId,
        propertyId: input.propertyId,
        actorId: input.actorId,
        action: 'STATUS_CHANGED',
        changes: [{ field: 'status', before: property.status, after: plan.propertyStatus }],
      })
      for (const charge of plan.charges)
        await createSystemCharge(tx, {
          tenantId: input.tenantId,
          contractId: contract.id,
          description: null,
          type: 'RECEIVABLE',
          amount: charge.amount,
          dueDate: charge.dueDate,
          createdById: input.actorId,
        })
      await recordContractAudit(tx, {
        tenantId: input.tenantId,
        contractId: contract.id,
        actorUserId: input.actorId,
        action: 'IMPORTED',
        toStatus: 'ACTIVE',
      })
      return contract.id
    })
  }
}

function importedContractParties(input: NewImportedContract): NewContractParty[] {
  const parties: NewContractParty[] = [
    { ...input.owner, role: 'LANDLORD' },
    { ...input.tenant, role: 'RENTER' },
  ]
  if (input.guarantor) parties.push({ ...input.guarantor, role: 'GUARANTOR' })
  return parties
}
