import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, radius, shadows, surface } from '@shared/theme/tokens'

export function getStatusFilterCountSx(active: boolean): SxProps<Theme> {
  return {
    display: 'grid',
    minWidth: 26,
    height: 26,
    placeItems: 'center',
    px: 0.6,
    borderRadius: `${radius.full}px`,
    bgcolor: active ? brand.magenta[500] : alpha.graphite[6],
    color: active ? surface.lightText : brand.neutral[500],
    fontSize: 15,
    fontWeight: 900,
  }
}

export const statusFilterOptionLabelSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 0.8,
} satisfies SxProps<Theme>

export const statusFilterMenuPaperSx = {
  mt: 0.6,
  borderRadius: `${radius.sm}px`,
  boxShadow: shadows.popover,
} satisfies SxProps<Theme>

export function getStatusFilterMenuItemSx(active: boolean): SxProps<Theme> {
  return {
    minHeight: 42,
    bgcolor: active ? alpha.magenta[8] : 'transparent',
    '&:hover': {
      bgcolor: alpha.magenta[8],
    },
  }
}
