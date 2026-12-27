import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded'
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded'
import SentimentSatisfiedAltRoundedIcon from '@mui/icons-material/SentimentSatisfiedAltRounded'
import BuildCircleRoundedIcon from '@mui/icons-material/BuildCircleRounded'

import type { ContractReviewCriterion } from '../types/contract-review'

export const contractReviewCriterionIcons = {
  OVERALL: CampaignRoundedIcon,
  SERVICE: SentimentSatisfiedAltRoundedIcon,
  MAINTENANCE_SPEED: BuildCircleRoundedIcon,
  BILLING_CLARITY: ReceiptLongRoundedIcon,
} as const satisfies Record<ContractReviewCriterion, unknown>

export const contractReviewScoreLabelKeys = [
  'scoreLabels.1',
  'scoreLabels.2',
  'scoreLabels.3',
  'scoreLabels.4',
  'scoreLabels.5',
] as const
