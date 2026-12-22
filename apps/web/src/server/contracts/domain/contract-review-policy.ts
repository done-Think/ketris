import { isPropertyOwner } from '@server/auth/domain/roles'
import {
  currentContractReviewPeriod,
  isReviewWindowOpen,
} from '@server/reviews/public/contract-review-period'
import {
  CONTRACT_REVIEW_OPTIONAL_CRITERIA,
  CONTRACT_REVIEW_REQUIRED_CRITERIA,
} from '@shared/contracts/reviews/contract-review'

import type {
  ContractReviewCandidate,
  ContractReviewerAccount,
  ContractReviewNoticeDue,
  ReviewActor,
  ReviewerType,
  ReviewParticipation,
} from '../types/contract-review'
import type { Contract } from './contract.entity'

const REVIEWER_PARTY_ROLES = ['RENTER', 'LANDLORD'] as const

export function canReviewAsAccount(
  role: ReviewActor['role'],
  accountTenantId: string,
  contractTenantId: string,
): boolean {
  if (role === 'RENTER') return true
  if (isPropertyOwner(role)) return accountTenantId === contractTenantId
  return accountTenantId !== contractTenantId
}

export function contractReviewerType(
  contract: Pick<Contract, 'tenantId' | 'parties'>,
  actor: ReviewActor,
): ReviewerType | null {
  if (!canReviewAsAccount(actor.role, actor.tenantId, contract.tenantId)) return null
  const roles = contract.parties
    .filter((party) => party.userId === actor.userId)
    .map(({ role }) => role)
  const linked = REVIEWER_PARTY_ROLES.find((role) => roles.includes(role))
  if (linked) return linked

  return isPropertyOwner(actor.role) ? 'LANDLORD' : null
}

export function contractReviewParticipation(
  contract: Pick<Contract, 'tenantId' | 'status' | 'startDate' | 'closedAt' | 'parties'>,
  actor: ReviewActor,
  now: Date,
): ReviewParticipation {
  const reviewerType = contractReviewerType(contract, actor)
  const eligible = reviewerType !== null
  const period = eligible ? currentContractReviewPeriod(contract, now) : null

  return {
    tenantId: contract.tenantId,
    subject: { type: 'AGENCY', id: contract.tenantId },
    criteria: eligible ? [...CONTRACT_REVIEW_REQUIRED_CRITERIA] : [],
    optionalCriteria: [...CONTRACT_REVIEW_OPTIONAL_CRITERIA],
    completedAt: period?.opensAt ?? null,
    ...(reviewerType ? { reviewerType } : {}),
    period,
  }
}

function isNoticeRecipient(account: ContractReviewerAccount, contractTenantId: string): boolean {
  return (
    REVIEWER_PARTY_ROLES.some((role) => role === account.partyRole) &&
    canReviewAsAccount(account.userRole, account.userTenantId, contractTenantId)
  )
}

export function contractReviewNoticesDue(
  candidates: readonly ContractReviewCandidate[],
  now: Date,
): ContractReviewNoticeDue[] {
  return candidates.flatMap((candidate) => {
    const period = currentContractReviewPeriod(candidate, now)
    if (!period || !isReviewWindowOpen(period.opensAt, now)) return []

    const recipients = new Map(
      candidate.reviewers
        .filter((account) => isNoticeRecipient(account, candidate.tenantId))
        .map(({ userId, userTenantId }) => [userId, userTenantId]),
    )
    return [...recipients].map(([userId, userTenantId]) => ({
      tenantId: candidate.tenantId,
      contractId: candidate.contractId,
      userId,
      userTenantId,
      period: period.key,
      moment: period.moment,
    }))
  })
}
