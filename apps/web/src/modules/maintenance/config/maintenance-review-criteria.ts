import HandymanRoundedIcon from '@mui/icons-material/HandymanRounded'
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import SentimentSatisfiedAltRoundedIcon from '@mui/icons-material/SentimentSatisfiedAltRounded'
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded'

import type { ReviewCriterion } from '../types/maintenance-review'

export const maintenanceReviewCriterionIcons = {
  QUALITY: HandymanRoundedIcon,
  DEADLINE: ScheduleRoundedIcon,
  PRICE: PaymentsRoundedIcon,
  SERVICE: SentimentSatisfiedAltRoundedIcon,
  RESOLUTION: TaskAltRoundedIcon,
} as const satisfies Record<ReviewCriterion, unknown>

export const maintenanceReviewScoreLabelKeys = [
  'scoreLabels.1',
  'scoreLabels.2',
  'scoreLabels.3',
  'scoreLabels.4',
  'scoreLabels.5',
] as const
