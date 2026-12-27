import type { ReviewSourceGateway } from '@server/reviews/public/reviews-container'

import { resolveContractReadScope } from '../domain/contract-access-rules'
import { contractReviewParticipation } from '../domain/contract-review-policy'
import type { ReviewActor, ReviewParticipation } from '../types/contract-review'
import type { ContractRepository } from './ports/contract-repository.port'

export class ContractReviewSource implements ReviewSourceGateway {
  readonly type = 'CONTRACT'

  constructor(
    private readonly repository: ContractRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async findParticipation(
    contractId: string,
    reviewer: ReviewActor,
  ): Promise<ReviewParticipation | null> {
    const scope = resolveContractReadScope(reviewer.tenantId, reviewer.userId, reviewer.role)
    const contract = await this.repository.findById(contractId, scope)
    return contract ? contractReviewParticipation(contract, reviewer, this.now()) : null
  }
}
