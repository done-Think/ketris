import { resolveContractReadScope } from '../domain/contract-access-rules'
import { contractReviewParticipation, contractReviewerType } from '../domain/contract-review-policy'
import { ContractNotFoundError } from '../domain/errors'
import type { Contract } from '../domain/contract.entity'
import type {
  ContractReviewPrompt,
  ContractReviewView,
  ReviewActor,
  SourceReviewView,
} from '../types/contract-review'
import type { GetContractInput, ListContractReviewPromptsInput } from '../types/use-case-inputs'
import type { ContractRepository } from './ports/contract-repository.port'

export function reviewActorOf(input: ListContractReviewPromptsInput): ReviewActor {
  return { userId: input.actorId, role: input.actorRole, tenantId: input.actorTenantId }
}

export async function loadReviewedContract(
  repository: ContractRepository,
  input: GetContractInput,
): Promise<Contract> {
  const scope = resolveContractReadScope(input.actorTenantId, input.actorId, input.actorRole)
  const contract = await repository.findById(input.contractId, scope)
  if (!contract) throw new ContractNotFoundError()
  return contract
}

export function presentContractReview(
  contract: Contract,
  actor: ReviewActor,
  view: SourceReviewView,
  now: Date,
): ContractReviewView {
  const participation = contractReviewParticipation(contract, actor, now)
  const period = participation.period

  return {
    ...view,
    optionalCriteria: view.criteria.length > 0 ? (participation.optionalCriteria ?? []) : [],
    period: period ? { key: period.key, moment: period.moment } : null,
    reviewerType: contractReviewerType(contract, actor),
  }
}

export function contractReviewPrompt(
  contract: Contract,
  view: ContractReviewView,
): ContractReviewPrompt | null {
  if (!view.canReview || !view.period || !view.reviewableUntil) return null

  return {
    contractId: contract.id,
    contractCode: contract.code,
    propertyTitle: contract.property.title,
    agencyName: contract.agencyName,
    period: view.period.key,
    moment: view.period.moment,
    reviewableUntil: view.reviewableUntil,
  }
}
