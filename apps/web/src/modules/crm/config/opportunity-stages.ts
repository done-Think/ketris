import { brand, supportColor } from '@shared/theme/tokens'

import type { OpportunityStatus } from '../types/opportunity'
import type { OpportunityStage } from '../types/opportunity-stage'

export const opportunityStageByStatus = {
  DRAFT: {
    status: 'DRAFT',
    labelKey: 'draft',
    color: brand.magenta[500],
    softColor: brand.magenta[50],
  },
  SENT: {
    status: 'SENT',
    labelKey: 'sent',
    color: brand.semantic.info,
    softColor: supportColor.infoSoft,
  },
  IN_NEGOTIATION: {
    status: 'IN_NEGOTIATION',
    labelKey: 'negotiation',
    color: brand.semantic.warning,
    softColor: supportColor.warningSoft,
  },
  ACCEPTED: {
    status: 'ACCEPTED',
    labelKey: 'accepted',
    color: brand.semantic.success,
    softColor: supportColor.successSoft,
  },
  REJECTED: {
    status: 'REJECTED',
    labelKey: 'rejected',
    color: brand.semantic.error,
    softColor: supportColor.errorSoft,
  },
} as const satisfies Record<OpportunityStatus, OpportunityStage>

export const opportunityStages: readonly OpportunityStage[] =
  Object.values(opportunityStageByStatus)
