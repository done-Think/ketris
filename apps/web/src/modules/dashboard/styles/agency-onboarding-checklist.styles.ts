import type { SxProps, Theme } from '@mui/material'

import { alpha, brand, iconSize, radius, supportColor } from '@shared/theme/tokens'

export const styles = {
  panel: { minWidth: 0, p: { xs: 2, md: 2.4 } },
  header: { alignItems: 'flex-start', justifyContent: 'space-between' },
  heading: { minWidth: 0 },
  title: { color: brand.graphite[500], fontSize: 15, fontWeight: 900 },
  subtitle: { mt: 0.3, color: brand.neutral[500], fontSize: 11.5, fontWeight: 700 },
  dismiss: { flexShrink: 0, color: brand.neutral[600], fontSize: 12, fontWeight: 800 },
  progress: { mt: 1.6 },
  progressText: { mb: 0.6, color: brand.graphite[500], fontSize: 12, fontWeight: 800 },
  progressBar: {
    height: 6,
    borderRadius: `${radius.full}px`,
    bgcolor: alpha.graphite[8],
    '& .MuiLinearProgress-bar': { borderRadius: `${radius.full}px` },
  },
  list: { m: 0, mt: 1.8, p: 0, listStyle: 'none', gap: 1 },
  item: {
    flexDirection: { xs: 'column', sm: 'row' },
    alignItems: { xs: 'flex-start', sm: 'center' },
    gap: { xs: 1, sm: 1.4 },
    p: 1.2,
    borderRadius: `${radius.md}px`,
    border: `1px solid ${alpha.graphite[8]}`,
  },
  stepText: { minWidth: 0, flex: 1 },
  stepTitle: { color: brand.graphite[500], fontSize: 13, fontWeight: 900 },
  stepDescription: { color: brand.neutral[500], fontSize: 12 },
  completedChip: {
    flexShrink: 0,
    bgcolor: supportColor.successSoft,
    color: brand.semantic.success,
    fontWeight: 800,
  },
  action: { flexShrink: 0, whiteSpace: 'nowrap' },
} satisfies Record<string, SxProps<Theme>>

export function getStepIconStyles(completed: boolean): SxProps<Theme> {
  return {
    display: 'grid',
    flexShrink: 0,
    width: 36,
    height: 36,
    placeItems: 'center',
    borderRadius: `${radius.sm}px`,
    bgcolor: completed ? supportColor.successSoft : alpha.magenta[8],
    color: completed ? brand.semantic.success : brand.magenta[500],
    '& svg': { fontSize: iconSize.xl },
  }
}
