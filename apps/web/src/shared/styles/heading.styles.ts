import type { SxProps, Theme } from '@mui/material'
import { brand } from '@shared/theme/tokens'

export const largeHeadingSx = {
  color: brand.graphite[500],
  fontSize: 24,
  fontWeight: 900,
} satisfies SxProps<Theme>

export const mediumHeadingSx = {
  color: brand.graphite[500],
  fontSize: 22,
  fontWeight: 900,
} satisfies SxProps<Theme>
