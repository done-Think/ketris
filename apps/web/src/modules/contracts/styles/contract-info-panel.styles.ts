import type { SxProps, Theme } from '@mui/material'
import { brand, alpha } from '@shared/theme/tokens'
import { mutedLabelSx } from '@shared/styles/muted-text.styles'

export const styles = {
  contractDetailPanel: { height: '100%' } satisfies SxProps<Theme>,
  stack: { flex: 1, justifyContent: 'space-between' } satisfies SxProps<Theme>,
  muiLink: { color: brand.magenta[500], fontSize: 15, fontWeight: 900 } satisfies SxProps<Theme>,
}

export const infoRowSx = {
  py: { xs: 1.35, md: 1.65 },
  borderBottom: '1px solid',
  borderColor: alpha.graphite[8],
  '&:last-child': { borderBottom: 0 },
} as const

export const infoLabelSx = mutedLabelSx

export const infoValueSx = {
  color: brand.graphite[500],
  fontSize: 15,
  fontWeight: 900,
  textAlign: 'right',
} as const
