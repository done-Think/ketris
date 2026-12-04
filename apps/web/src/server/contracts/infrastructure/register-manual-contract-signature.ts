import { Prisma } from '@prisma/client'
import type { ContractDataProtector } from '../application/ports/contract-data-protector.port'
import type { ContractManualSignatureEvidence, ContractWorkflowScope } from '../types/workflow'
import { insertCharge } from '@server/financial/infrastructure/charge-writes'
import { recordPropertyFieldHistory } from '@server/properties/infrastructure/record-property-history'
import {
  ContractPartyAlreadySignedError,
  ContractPropertyHasActiveContractError,
} from '../domain/errors'
import {
  assertPropertyFreeForActivation,
  decideManualSignature,
  planContractActivation,
  shouldActivateContract,
} from '../domain/contract-activation-rules'
import { readContractAfterWrite, runManagedContractMutation } from './contract-write-transaction'
import { recordContractAudit } from './contract-audit'

export function registerManualContractSignature(
  protector: ContractDataProtector,
  contractId: string,
  partyId: string,
  scope: ContractWorkflowScope,
  evidence: ContractManualSignatureEvidence,
) {
  return runManagedContractMutation(contractId, scope, async (tx, contract) => {
    const party = contract.parties.find((candidate) => candidate.id === partyId)
    const decision = decideManualSignature(
      {
        status: contract.status,
        dataRevision: contract.dataRevision,
        parties: contract.parties.map((candidate) => ({
          id: candidate.id,
          role: candidate.role,
          signatureStatus: candidate.signature?.status,
        })),
        documents: contract.documents,
      },
      { partyId, documentId: evidence.documentId },
    )
    const signature = {
      status: 'SIGNED' as const,
      signedAt: new Date(),
      signedById: scope.actorId,
      method: 'MANUAL' as const,
      documentId: decision.documentId,
      documentSha256: decision.documentSha256,
      registeredIp: evidence.clientIp,
      registeredUserAgent: evidence.userAgent?.slice(0, 512) ?? null,
    }
    if (party?.signature) {
      const changed = await tx.contractSignature.updateMany({
        where: {
          id: party.signature.id,
          contractPartyId: partyId,
          status: 'PENDING',
          contractParty: { contractId: contractId, contract: { tenantId: scope.tenantId } },
        },
        data: signature,
      })
      if (!changed.count) throw new ContractPartyAlreadySignedError()
    } else await tx.contractSignature.create({ data: { contractPartyId: partyId, ...signature } })
    const parties = await tx.contractParty.findMany({
      where: { contractId: contractId, contract: { tenantId: scope.tenantId } },
      select: { signature: { select: { status: true } } },
    })
    const activate = shouldActivateContract(parties.map((candidate) => candidate.signature?.status))
    if (activate) {
      await tx.$queryRaw`SELECT id FROM properties WHERE id = ${contract.propertyId} AND "tenantId" = ${scope.tenantId} FOR UPDATE`
      const property = await tx.property.findFirstOrThrow({
        where: { id: contract.propertyId, tenantId: scope.tenantId },
        select: { purpose: true, status: true },
      })
      assertPropertyFreeForActivation({
        otherActiveContracts: await tx.contract.count({
          where: {
            tenantId: scope.tenantId,
            propertyId: contract.propertyId,
            status: 'ACTIVE',
            id: { not: contractId },
          },
        }),
      })
      const now = new Date()
      const plan = planContractActivation(contract, property, now)
      await tx.contract
        .update({
          where: { id: contractId, tenantId: scope.tenantId },
          data: { status: 'ACTIVE', activatedAt: now, activatedById: scope.actorId },
        })
        .catch((error: unknown) => {
          throw isOneActivePerPropertyViolation(error)
            ? new ContractPropertyHasActiveContractError()
            : error
        })
      await tx.property.update({
        where: { id: contract.propertyId, tenantId: scope.tenantId },
        data: {
          status: plan.propertyStatus,
          updatedById: scope.actorId,
        },
      })
      await insertCharge(tx, {
        tenantId: scope.tenantId,
        contractId,
        description: null,
        type: 'RECEIVABLE',
        amount: plan.firstCharge.amount,
        dueDate: plan.firstCharge.dueDate,
        status: 'PENDING',
        createdById: scope.actorId,
        actorType: 'SYSTEM',
      })
      await recordPropertyFieldHistory(tx, {
        tenantId: scope.tenantId,
        propertyId: contract.propertyId,
        actorId: scope.actorId,
        action: 'STATUS_CHANGED',
        changes: [
          {
            field: 'status',
            before: property.status,
            after: plan.propertyStatus,
          },
        ],
      })
    }
    await recordContractAudit(tx, {
      tenantId: scope.tenantId,
      contractId,
      actorUserId: scope.actorId,
      action: 'MANUAL_SIGNATURE_REGISTERED',
      changedFields: activate ? ['parties.signature', 'status'] : ['parties.signature'],
      fromStatus: contract.status,
      toStatus: activate ? 'ACTIVE' : contract.status,
      documentId: decision.documentId,
    })
    return readContractAfterWrite(tx, contractId, scope.tenantId, protector)
  })
}

function isOneActivePerPropertyViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    JSON.stringify(error.meta ?? {}).includes('propertyId')
  )
}
