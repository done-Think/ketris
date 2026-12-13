import type { SxProps, Theme } from '@mui/material'
import { alpha, brand } from '@shared/theme/tokens'

import { cardSx } from './platform-tenant-detail-page.styles'

export const styles = {
  card: { ...cardSx, overflow: 'hidden' },
  title: {
    color: brand.graphite[500],
    fontSize: 16,
    fontWeight: 900,
    px: 2.2,
    pt: 2.2,
    pb: 1.4,
  },
  divider: { borderColor: alpha.graphite[6] },
  message: { color: brand.neutral[500], fontSize: 13, p: 2.2 },
  list: { listStyle: 'none', m: 0, p: 0 },
  item: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    columnGap: 1.6,
    rowGap: 0.6,
    alignItems: 'center',
    px: 2.2,
    py: 1.6,
    borderBottom: '1px solid',
    borderColor: alpha.graphite[6],
    '&:last-of-type': { borderBottom: 0 },
  },
  month: {
    color: brand.graphite[500],
    fontSize: 14,
    fontWeight: 800,
    overflowWrap: 'anywhere',
    '&::first-letter': { textTransform: 'uppercase' },
  },
  detail: { color: brand.neutral[500], fontSize: 12.5, overflowWrap: 'anywhere' },
  total: { color: brand.graphite[500], fontSize: 14, fontWeight: 800, textAlign: 'right' },
  actions: { gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' },
} satisfies Record<string, SxProps<Theme>>
