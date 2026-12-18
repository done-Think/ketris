import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, radius } from '@shared/theme/tokens'

export const styles = {
  paper: { borderRadius: `${radius.sm}px`, overflow: 'hidden' },
  dialogTitle: {
    px: { xs: 2, md: 2.6 },
    pt: 2.4,
    pb: 1,
    color: brand.graphite[500],
    fontSize: { xs: 20, md: 24 },
    fontWeight: 900,
  },
  dialogContent: { px: { xs: 2, md: 2.6 }, pb: 2 },
  message: { color: 'text.secondary', typography: 'body2' },
  planTitle: {
    color: brand.neutral[500],
    fontSize: 11,
    fontWeight: 900,
    textTransform: 'uppercase',
    mt: 2.4,
    mb: 1,
  },
  fields: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
    gap: 1.4,
    m: 0,
    p: 1.6,
    border: '1px solid',
    borderColor: alpha.graphite[6],
    borderRadius: `${radius.sm}px`,
  },
  label: { color: 'text.secondary', typography: 'body2' },
  value: { m: 0, typography: 'subtitle1', fontWeight: 600 },
  dialogActions: {
    px: { xs: 2, md: 2.6 },
    pt: 0,
    pb: 2.6,
    flexWrap: 'wrap',
    gap: 1,
    '& > :not(style) ~ :not(style)': { ml: 0 },
  },
} satisfies Record<string, SxProps<Theme>>
