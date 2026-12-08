import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, radius, surface } from '@shared/theme/tokens'
import { mutedSmallCaptionSx } from '@shared/styles/muted-text.styles'

export const boxSx: SxProps<Theme> = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr' },
  gap: 1.2,
}

export const boxSx2: SxProps<Theme> = {
  border: '1px solid',
  borderColor: alpha.graphite[8],
  borderRadius: `${radius.sm}px`,
  bgcolor: surface.paper,
  p: 1.2,
}

export const typographySx: SxProps<Theme> = mutedSmallCaptionSx

export const typographySx2: SxProps<Theme> = {
  color: brand.graphite[500],
  fontSize: 14,
  fontWeight: 900,
}
