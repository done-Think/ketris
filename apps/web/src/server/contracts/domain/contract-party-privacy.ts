import { digitsOnly } from '@shared/lib/utils/digits'

import type { ContractReadScope } from '../types/contract-entity'

interface PartyWithCpf {
  userId: string | null
  cpf: string
}

export function maskCpf(cpf: string): string {
  return '***.***.***-' + digitsOnly(cpf).slice(-2)
}

function readerUserId(scope: ContractReadScope): string | undefined {
  if (scope.kind === 'party') return scope.userId
  if (scope.kind === 'propertyOwner') return scope.ownerId
  return scope.landlordUserId
}

export function redactPartyCpfsForReader<
  Party extends PartyWithCpf,
  Subject extends { tenantId: string; parties: Party[] },
>(contract: Subject, scope: ContractReadScope): Subject {
  if (scope.kind === 'tenant' && scope.tenantId === contract.tenantId) return contract
  const userId = readerUserId(scope)
  return {
    ...contract,
    parties: contract.parties.map((party) =>
      userId && party.userId === userId ? party : { ...party, cpf: maskCpf(party.cpf) },
    ),
  }
}
