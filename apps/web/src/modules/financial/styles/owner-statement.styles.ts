import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, radius, shadows, surface } from '@shared/theme/tokens'

export const styles = {
  page: { width: '100%', overflowWrap: 'anywhere', p: { xs: 2, md: 3.5 } },
  kpis: {
    display: 'grid',
    gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(3, minmax(0, 1fr))' },
    gap: { xs: 1.4, md: 1.8 },
  },
  list: { display: 'grid', gap: 2.2 },
  card: {
    minWidth: 0,
    bgcolor: surface.paper,
    borderRadius: `${radius.md}px`,
    boxShadow: shadows.crmCardCompact,
    p: { xs: 2, md: 2.4 },
  },
  cardHeader: {
    display: 'flex',
    flexDirection: { xs: 'column', md: 'row' },
    alignItems: { xs: 'flex-start', md: 'flex-start' },
    justifyContent: 'space-between',
    gap: 1.2,
  },
  titleBlock: { minWidth: 0 },
  title: { color: brand.graphite[500], fontSize: 16, fontWeight: 900 },
  muted: { color: brand.neutral[500], fontSize: 12 },
  links: { display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.6 },
  divider: { my: 1.5, borderColor: alpha.graphite[8] },
  sectionTitle: { color: brand.graphite[500], fontSize: 13, fontWeight: 800, mb: 0.8 },
  section: { minWidth: 0, '& + &': { mt: 2 } },
  tableContainer: { overflowX: 'auto' },
  table: {
    minWidth: 560,
    '& .MuiTableCell-root': { borderColor: 'divider', px: 1.2, py: 0.9, fontSize: 13 },
    '& .MuiTableHead-root .MuiTableCell-root': {
      color: brand.neutral[500],
      fontSize: 11,
      fontWeight: 800,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
    },
  },
  amount: { textAlign: 'right', whiteSpace: 'nowrap' },
  date: { whiteSpace: 'nowrap' },
  empty: { color: 'text.secondary', fontSize: 13 },
  total: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 1,
    mt: 1.6,
    color: brand.graphite[500],
    fontSize: 14,
    fontWeight: 900,
  },
  error: { display: 'grid', justifyItems: 'start', gap: 1.2, p: 3 },
} satisfies Record<string, SxProps<Theme>>
