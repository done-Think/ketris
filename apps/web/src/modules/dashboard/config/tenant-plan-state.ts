import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import HourglassBottomRounded from '@mui/icons-material/HourglassBottomRounded'
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded'
import VerifiedRounded from '@mui/icons-material/VerifiedRounded'
import type { ChipProps } from '@mui/material'

import type { TenantPlanState } from '../types/tenant-plan'

export const EXPIRING_ACCESS_DAYS = 5

export const tenantPlanStateColors = {
  EXEMPT: 'success',
  TRIAL: 'info',
  ACTIVE: 'success',
  EXPIRING: 'warning',
  OVERDUE: 'error',
} as const satisfies Record<TenantPlanState, ChipProps['color']>

export const tenantPlanStateIcons = {
  EXEMPT: VerifiedRounded,
  TRIAL: HourglassTopRounded,
  ACTIVE: CheckCircleRounded,
  EXPIRING: HourglassBottomRounded,
  OVERDUE: ErrorOutlineRounded,
} as const satisfies Record<TenantPlanState, typeof CheckCircleRounded>

export const dataSafeNoticeStates: readonly TenantPlanState[] = ['OVERDUE']
