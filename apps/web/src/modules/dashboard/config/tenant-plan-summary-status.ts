import type { ChipProps } from '@mui/material'

import type { TenantPlanSummaryStatus } from '../types/tenant-plan'

export const tenantPlanSummaryStatusColors = {
  ACTIVE: 'success',
  PENDING: 'warning',
  OFFLINE: 'default',
} as const satisfies Record<TenantPlanSummaryStatus, ChipProps['color']>
