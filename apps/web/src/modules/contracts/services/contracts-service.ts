import type {
  EditContractPayload,
  ContractHistoryPage,
  ContractOpportunityFilters,
  ContractOpportunitiesPage,
  SignContractPartyPayload,
  ContractPartyUserLink,
} from '../types/service'
import type {
  ContractRentAdjustmentPayload,
  ContractRentAdjustmentResponse,
} from '../types/workflow'
import type {
  AmendContractPayload,
  ContractLifecycleResponse,
  ContractVersionsResponse,
  RenewContractPayload,
  TerminateContractPayload,
} from '../types/service'
import type {
  ContractReview,
  ContractReviewPayload,
  ContractReviewPrompt,
  ContractReviewPromptsResponse,
  ContractReviewResponse,
  ContractReviewStatus,
} from '../types/contract-review'
import { BaseService } from '@shared/lib/api/base-service'
import type {
  ApiContract,
  ContractListFilters,
  ContractResponse,
  CreateContractPayload,
  ListContractsResponse,
} from '../types/service'

export class ContractsService extends BaseService {
  private readonly path = '/contracts'

  list(filters: ContractListFilters = {}): Promise<ListContractsResponse> {
    const params = Object.fromEntries(
      Object.entries(filters)
        .filter(([, value]) => value !== undefined && value !== '')
        .map(([key, value]) => [key, String(value)]),
    )

    return this.http.get<ListContractsResponse>(this.path, { params })
  }

  get(id: string): Promise<ApiContract> {
    return this.http.get<ContractResponse>(`${this.path}/${id}`).then((data) => data.contract)
  }

  create(payload: CreateContractPayload): Promise<ApiContract> {
    return this.http.post<ContractResponse>(this.path, payload).then((data) => data.contract)
  }

  signParty(
    contractId: string,
    partyId: string,
    payload: SignContractPartyPayload,
  ): Promise<ApiContract> {
    return this.http
      .post<ContractResponse>(`${this.path}/${contractId}/parties/${partyId}/sign`, payload)
      .then((data) => data.contract)
  }
  edit(id: string, payload: EditContractPayload): Promise<ApiContract> {
    return this.http
      .patch<ContractResponse>(this.path + '/' + id, payload)
      .then((data) => data.contract)
  }

  transition(id: string, action: 'cancel' | 'close', reason: string): Promise<ApiContract> {
    return this.http
      .post<ContractResponse>(this.path + '/' + id + '/' + action, { reason })
      .then((data) => data.contract)
  }

  adjustRent(
    id: string,
    payload: ContractRentAdjustmentPayload,
  ): Promise<ContractRentAdjustmentResponse> {
    return this.http.post<ContractRentAdjustmentResponse>(
      this.path + '/' + id + '/rent-adjustment',
      payload,
    )
  }

  renew(id: string, payload: RenewContractPayload): Promise<ContractLifecycleResponse> {
    return this.http.post(this.path + '/' + id + '/renewal', payload)
  }

  amend(id: string, payload: AmendContractPayload): Promise<ContractLifecycleResponse> {
    return this.http.post(this.path + '/' + id + '/amendments', payload)
  }

  terminate(id: string, payload: TerminateContractPayload): Promise<ContractLifecycleResponse> {
    return this.http.post(this.path + '/' + id + '/termination', payload)
  }

  versions(id: string): Promise<ContractVersionsResponse> {
    return this.http.get(this.path + '/' + id + '/versions')
  }

  history(id: string, page: number, pageSize = 10): Promise<ContractHistoryPage> {
    return this.http.get(this.path + '/' + id + '/history', { params: { page, pageSize } })
  }

  opportunities(filters: ContractOpportunityFilters): Promise<ContractOpportunitiesPage> {
    return this.http.get(this.path + '/opportunities', { params: filters })
  }

  linkParty(id: string, partyId: string, email: string): Promise<ContractPartyUserLink> {
    return this.http.post(this.path + '/' + id + '/parties/' + partyId + '/link-user', { email })
  }

  getReview(id: string): Promise<ContractReviewStatus> {
    return this.http.get<ContractReviewStatus>(this.path + '/' + id + '/review')
  }

  rateContract(id: string, payload: ContractReviewPayload): Promise<ContractReview> {
    return this.http
      .post<ContractReviewResponse>(this.path + '/' + id + '/review', payload)
      .then((data) => data.review)
  }

  updateReview(id: string, payload: ContractReviewPayload): Promise<ContractReview> {
    return this.http
      .patch<ContractReviewResponse>(this.path + '/' + id + '/review', payload)
      .then((data) => data.review)
  }

  reviewPrompts(): Promise<ContractReviewPrompt[]> {
    return this.http
      .get<ContractReviewPromptsResponse>(this.path + '/review-prompts')
      .then((data) => data.prompts)
  }
}

export const contractsService = new ContractsService()
