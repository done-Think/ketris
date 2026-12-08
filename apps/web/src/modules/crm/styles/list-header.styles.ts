import type { SxProps, Theme } from '@mui/material'
import { brand, dashboardLayout, surface } from '@shared/theme/tokens'

export const listHeaderActionsSx = {
  width: '100%',
  alignItems: { xs: 'stretch', sm: 'center' },
  [dashboardLayout.desktopMediaQuery]: { width: 'auto' },
} satisfies SxProps<Theme>

export const listHeaderDisabledActionSx = {
  bgcolor: brand.magenta[500],
  color: surface.lightText,
  opacity: 1,
} satisfies SxProps<Theme>
