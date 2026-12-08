import type { SxProps, Theme } from '@mui/material'
import { brand, radius, surface } from '@shared/theme/tokens'
import {
  statusFilterMenuPaperSx,
  getStatusFilterMenuItemSx,
} from '@shared/styles/status-filter.styles'

export const stackSx: SxProps<Theme> = { display: { xs: 'none', md: 'flex' } }

export function getMenuItemSx(active: boolean): SxProps<Theme> {
  return getStatusFilterMenuItemSx(active)
}

export const extraStyleSx1: SxProps<Theme> = statusFilterMenuPaperSx

export function extraStyleSx2(isDesktop: boolean, isColumn: boolean): SxProps<Theme> {
  return {
    display: isDesktop ? { xs: 'flex', md: 'none' } : 'flex',
    width: isColumn ? '100%' : { xs: '100%', sm: 160 },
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
  }
}
