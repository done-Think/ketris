import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, iconSize, radius, surface } from '@shared/theme/tokens'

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
  rowStar: { color: brand.semantic.warning, fontSize: iconSize.sm },
  rowCount: { color: 'text.secondary', fontSize: 13, fontWeight: 600, textAlign: 'right' },
  bar: {
    height: 8,
    borderRadius: `${radius.full}px`,
    bgcolor: alpha.graphite[8],
  },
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
