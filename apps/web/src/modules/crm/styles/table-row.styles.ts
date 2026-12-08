import type { SxProps, Theme } from '@mui/material'
import { alpha, surface } from '@shared/theme/tokens'

export const tableNameTextSx = {
  minWidth: 0,
  fontSize: 16,
  fontWeight: 650,
} satisfies SxProps<Theme>

export function getStripedRowSx(index: number): SxProps<Theme> {
  return {
    height: 58,
    bgcolor: index % 2 === 1 ? surface.app : surface.paper,
    transition: 'background-color 160ms ease',
    '&:hover': { bgcolor: alpha.graphite[6] },
  }
}
