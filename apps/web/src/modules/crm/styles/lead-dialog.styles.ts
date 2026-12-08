import type { SxProps, Theme } from '@mui/material'
import { brand } from '@shared/theme/tokens'

export const leadDialogEyebrowSx = {
  color: brand.magenta[600],
  fontSize: 13,
  fontWeight: 900,
} satisfies SxProps<Theme>

export const leadDialogContentSx = {
  px: { xs: 2, md: 2.8 },
  pb: 2.5,
  pt: 0,
} satisfies SxProps<Theme>
