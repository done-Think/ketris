import { Box } from '@mui/material'
import { getStatusFilterCountSx } from '@shared/styles/status-filter-count.styles'
import * as maintenanceStyles from '../styles/maintenance-filter-option-label.styles'

import type { MaintenanceFilterOptionLabelProps } from '../types/maintenance'

export function MaintenanceFilterOptionLabel({
  active,
  count,
  label,
}: MaintenanceFilterOptionLabelProps) {
  return (
    <Box component="span" sx={maintenanceStyles.boxSx}>
      <Box component="span">{label}</Box>
      <Box component="span" sx={getStatusFilterCountSx(active)}>
        {count}
      </Box>
    </Box>
  )
}
