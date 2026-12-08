import type { SxProps, Theme } from '@mui/material'
import { brand } from '@shared/theme/tokens'

export const mutedLabelSx = {
  color: brand.neutral[500],
  fontSize: 15,
  fontWeight: 700,
} satisfies SxProps<Theme>

export const mutedCaptionSx = {
  color: brand.neutral[500],
  fontSize: 12,
  fontWeight: 800,
} satisfies SxProps<Theme>

export const mutedSmallCaptionSx = {
  color: brand.neutral[500],
  fontSize: 11,
  fontWeight: 800,
} satisfies SxProps<Theme>
