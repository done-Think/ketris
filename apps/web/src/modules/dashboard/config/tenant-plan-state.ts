import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import HourglassBottomRounded from '@mui/icons-material/HourglassBottomRounded'
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded'
import ScheduleRounded from '@mui/icons-material/ScheduleRounded'
import VerifiedRounded from '@mui/icons-material/VerifiedRounded'
import WorkspacePremiumRounded from '@mui/icons-material/WorkspacePremiumRounded'
import type { ChipProps } from '@mui/material'

import type { TenantPlanState } from '../types/tenant-plan'

export const tenantPlanStateColors = {
  EXEMPT: 'success',
  ACTIVE: 'success',
  OVERDUE: 'error',
  PENDING: 'warning',
  TRIAL: 'info',
  EXPIRED: 'default',
  REQUIRED: 'default',
} as const satisfies Record<TenantPlanState, ChipProps['color']>

export const tenantPlanStateIcons = {
  EXEMPT: VerifiedRounded,
  ACTIVE: CheckCircleRounded,
  OVERDUE: ErrorOutlineRounded,
  PENDING: ScheduleRounded,
  TRIAL: HourglassTopRounded,
  EXPIRED: HourglassBottomRounded,
  REQUIRED: WorkspacePremiumRounded,
} as const satisfies Record<TenantPlanState, typeof CheckCircleRounded>

export const dataSafeNoticeStates: readonly TenantPlanState[] = [
  'OVERDUE',
  'PENDING',
  'EXPIRED',
  'REQUIRED',
]
