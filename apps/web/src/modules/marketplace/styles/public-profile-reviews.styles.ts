import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, iconSize, radius, reviewColor, surface } from '@shared/theme/tokens'

export const styles = {
  section: {
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: `${radius.sm}px`,
    bgcolor: surface.paper,
    p: { xs: 2, md: 2.5 },
    mb: 2.5,
  },
  title: { color: surface.darkText, fontSize: 18, fontWeight: 700, mb: 1.6 },
  body: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', sm: 'auto minmax(0, 1fr)' },
    alignItems: 'center',
    gap: { xs: 2, sm: 3 },
  },
  ringColumn: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.6 },
  ring: { position: 'relative', display: 'inline-flex' },
  ringTrack: { color: alpha.graphite[8] },
  ringCenter: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOutOf: { color: 'text.secondary', fontSize: 11, fontWeight: 600 },
  count: { color: 'text.secondary', fontSize: 13, fontWeight: 600, textAlign: 'center' },
  rows: { display: 'grid', gap: 0.8, minWidth: 0, listStyle: 'none', p: 0, m: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '36px minmax(0, 1fr) 32px',
    alignItems: 'center',
    gap: 1,
  },
  rowLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 0.3,
    color: brand.graphite[500],
    fontSize: 13,
    fontWeight: 700,
  },
  rowStar: { color: reviewColor.star, fontSize: iconSize.sm },
  rowCount: { color: 'text.secondary', fontSize: 13, fontWeight: 600, textAlign: 'right' },
  bar: {
    height: 8,
    borderRadius: `${radius.full}px`,
    bgcolor: alpha.graphite[8],
  },
  breakdown: { display: 'grid', gap: 2, mt: 2.5 },
  breakdownTitle: { color: surface.darkText, fontSize: 14, fontWeight: 700, mb: 1 },
  breakdownHint: { color: 'text.secondary', fontWeight: 400 },
  typeCards: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
    gap: 1.2,
    listStyle: 'none',
    p: 0,
    m: 0,
  },
  typeCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 1.5,
    minWidth: 0,
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: `${radius.sm}px`,
    p: 1.5,
  },
  typeIcon: {
    width: 38,
    height: 38,
    borderRadius: 1.2,
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    bgcolor: alpha.graphite[8],
  },
  typeText: { minWidth: 0 },
  typeLabel: { color: 'text.secondary', fontSize: 13 },
  typeScore: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 0.8 },
  typeAverage: { color: surface.darkText, fontSize: 20, fontWeight: 800, lineHeight: 1.2 },
  typeStar: { color: reviewColor.star, fontSize: iconSize.sm },
  typeCount: { color: 'text.secondary', fontSize: 13 },
  typePending: { color: 'text.secondary', fontSize: 13, fontWeight: 600 },
  criteriaRow: {
    display: 'grid',
    gridTemplateColumns: {
      xs: 'minmax(0, 1fr) auto',
      sm: 'minmax(160px, 260px) minmax(0, 1fr) 84px',
    },
    alignItems: 'center',
    columnGap: 1.5,
    rowGap: 0.4,
  },
  criteriaLabel: { color: brand.graphite[500], fontSize: 14, overflowWrap: 'anywhere' },
  criteriaBar: { gridColumn: { xs: '1 / -1', sm: 'auto' }, gridRow: { xs: 2, sm: 'auto' } },
  criteriaValue: { fontSize: 14, fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' },
  criteriaCount: { color: 'text.secondary', fontWeight: 400, ml: 0.6 },
  note: { color: 'text.secondary', fontSize: 12, mt: 1.8 },
  empty: { color: 'text.secondary', fontSize: 14, lineHeight: 1.5 },
} satisfies Record<string, SxProps<Theme>>

export function getRingValueStyles({ accentColor }: { accentColor: string }): SxProps<Theme> {
  return { color: accentColor, position: 'absolute', left: 0 }
}

export function getAverageStyles({ accentColor }: { accentColor: string }): SxProps<Theme> {
  return { color: accentColor, fontSize: 26, fontWeight: 800, lineHeight: 1 }
}

export function getBarStyles({ accentColor }: { accentColor: string }): SxProps<Theme> {
  return { ...styles.bar, '& .MuiLinearProgress-bar': { bgcolor: accentColor } }
}

export function getTypeIconStyles({ accentColor }: { accentColor: string }): SxProps<Theme> {
  return { ...styles.typeIcon, color: accentColor }
}
