import { brand, radius, surface, motion } from '@shared/theme/tokens'
import type { SxProps, Theme } from '@mui/material'
import {
  getStatusFilterMenuItemSx,
  statusFilterMenuPaperSx,
  statusFilterOptionLabelSx,
} from '@shared/styles/status-filter.styles'

export const styles = {
  menuPaper: statusFilterMenuPaperSx,
  textField: {
    display: { xs: 'block', sm: 'none' },
    width: '100%',
    mb: 1.8,
    '& .MuiOutlinedInput-root': {
      minHeight: 46,
      borderRadius: `${radius.sm}px`,
      bgcolor: surface.paper,
      color: brand.graphite[500],
      fontSize: 14,
      fontWeight: 800,
      '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
        borderColor: 'transparent',
        borderWidth: 0,
      },
    },
    '& .MuiOutlinedInput-notchedOutline': {
      borderColor: 'transparent',
      borderWidth: 0,
    },
    '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': {
      borderColor: 'transparent',
    },
    '& .MuiSelect-select': {
      display: 'flex',
      alignItems: 'center',
      gap: 0.8,
    },
  },
  stack: { display: { xs: 'none', sm: 'flex' }, mb: 1.8 },
  dashboardStatusFilterButton: { transition: motion.transition.bordered },
  box: statusFilterOptionLabelSx,
} satisfies Record<string, SxProps<Theme>>

export function getMenuItemStyles(active: boolean): SxProps<Theme> {
  return getStatusFilterMenuItemSx(active)
}
