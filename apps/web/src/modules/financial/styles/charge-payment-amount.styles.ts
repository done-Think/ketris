import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, radius } from '@shared/theme/tokens'

export const styles = {
  box: { p: 1.5, borderRadius: `${radius.sm}px`, bgcolor: alpha.graphite[6] },
  line: { color: 'text.secondary', fontSize: 13 },
  value: { color: brand.graphite[500], fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' },
  total: { color: brand.graphite[500], fontSize: 15, fontWeight: 900, whiteSpace: 'nowrap' },
} satisfies Record<string, SxProps<Theme>>
