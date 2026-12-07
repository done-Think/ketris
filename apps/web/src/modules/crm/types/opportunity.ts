import type {
  ListOpportunityResponsiblesResponseDTO,
  CreateOpportunityRequestDTO,
  OpportunityDTO,
  PatchOpportunityRequestDTO,
  RespondOpportunityRequestDTO,
} from '@shared/types/generated/crm/dto'
import type { z } from 'zod'

import type {
  createEditOpportunityFormSchema,
  createOpportunityFormSchema,
  opportunityStatusSchema,
} from '../schemas/opportunity-schema'

export type OpportunityStatus = z.infer<typeof opportunityStatusSchema>
export type OpportunityFilters = Omit<
  import('@shared/types/generated/crm/dto').ListOpportunitiesQueryDTO,
  'includeArchived' | 'statuses'
> & { includeArchived?: boolean; statuses?: OpportunityStatus[] }
export type UpdateOpportunityPayload = PatchOpportunityRequestDTO
export type OpportunityEditFormValues = z.infer<ReturnType<typeof createEditOpportunityFormSchema>>
export type CreateOpportunityFormValues = z.infer<ReturnType<typeof createOpportunityFormSchema>>

export type Opportunity = OpportunityDTO

export interface UpdateOpportunityInput {
  id: string
  changes: UpdateOpportunityPayload
}

export type CreateOpportunityPayload = CreateOpportunityRequestDTO

export type OpportunityResponseAction = RespondOpportunityRequestDTO['action']

export type RespondOpportunityPayload = RespondOpportunityRequestDTO

export type OpportunityResponsibleOption =
  ListOpportunityResponsiblesResponseDTO['responsibles'][number]
