import type { SxProps, Theme } from '@mui/material'

export const stackSx: SxProps<Theme> = { display: { xs: 'none', sm: 'flex' }, mb: -0.25 }

export const boxSx: SxProps<Theme> = statusFilterOptionLabelSx

import { alpha, brand, radius, surface } from '@shared/theme/tokens'
import {
  statusFilterMenuPaperSx,
  statusFilterOptionLabelSx,
} from '@shared/styles/status-filter.styles'

export const selectSx = {
  width: { xs: '100%', sm: 160 },
  display: { xs: 'block', sm: 'none' },
  '& .MuiOutlinedInput-root': {
    minHeight: 46,
    borderRadius: `${radius.sm}px`,
    bgcolor: surface.paper,
    color: brand.graphite[500],
    fontSize: 18,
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
}
export const menuProps = {
  PaperProps: {
    sx: statusFilterMenuPaperSx,
  },
}
export function menuItemSx(active: boolean) {
  return {
    minHeight: 46,
    bgcolor: active ? alpha.magenta[8] : 'transparent',
    '&:hover': {
      bgcolor: alpha.magenta[8],
    },
  }
}
