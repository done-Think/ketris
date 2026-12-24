import type { SxProps, Theme } from '@mui/material'
import { alpha, brand } from '@shared/theme/tokens'

export const styles = {
  options: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
    listStyle: 'none',
    m: 0,
    p: 0,
    borderRadius: 'inherit',
    overflow: 'hidden',
  },
  option: {
    display: 'flex',
    flexDirection: 'column',
    gap: 0.8,
    px: 2.4,
    py: 2.6,
    borderStyle: 'dashed',
    borderColor: alpha.graphite[18],
    borderWidth: 0,
    '&:not(:first-of-type)': {
      borderTopWidth: { xs: '1px', md: 0 },
      borderLeftWidth: { xs: 0, md: '1px' },
    },
  },
  currentOption: { bgcolor: alpha.magenta[6] },
  optionHeader: { alignItems: 'center', justifyContent: 'space-between', gap: 1, minHeight: 28 },
  optionName: { color: brand.graphite[500], fontSize: 16, fontWeight: 500 },
  optionPrice: {
    color: brand.graphite[500],
    fontSize: 26,
    fontWeight: 700,
    letterSpacing: '-0.5px',
    lineHeight: 1.1,
  },
  perMonth: { ml: 0.4, color: 'text.secondary', fontSize: 14, fontWeight: 400, letterSpacing: 0 },
  optionUnits: { mt: 0.6, color: brand.graphite[500], typography: 'body2', fontWeight: 500 },
  optionDetail: { color: 'text.secondary', typography: 'body2' },
} satisfies Record<string, SxProps<Theme>>
