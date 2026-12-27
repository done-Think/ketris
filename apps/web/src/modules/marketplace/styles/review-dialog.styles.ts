import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, iconSize, radius } from '@shared/theme/tokens'

export const styles = {
  subtitle: { color: brand.neutral[500], fontSize: 14, mt: 0.4, overflowWrap: 'anywhere' },
  content: { display: 'grid', gap: 2, pt: 0.5 },
  optional: { color: brand.neutral[500], fontWeight: 400 },
  counter: { color: brand.neutral[500], fontSize: 12, textAlign: 'right', mt: -1.2 },
  quote: {
    bgcolor: alpha.graphite[6],
    borderRadius: `${radius.sm}px`,
    color: brand.graphite[500],
    fontSize: 14,
    lineHeight: 1.5,
    px: 1.6,
    py: 1.2,
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  },
  note: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 0.8,
    color: brand.neutral[500],
    fontSize: 12.5,
    lineHeight: 1.45,
  },
  noteIcon: { fontSize: iconSize.sm, mt: 0.2, flex: 'none' },
  actions: { px: 3, pb: 2.5 },
} satisfies Record<string, SxProps<Theme>>
