import type { SxProps, Theme } from '@mui/material'

import { alpha, brand, radius } from '@shared/theme/tokens'

export const styles = {
  stack: { px: 2, py: { xs: 4, md: 5 }, textAlign: 'center' },
  icon: {
    display: 'grid',
    width: 48,
    height: 48,
    placeItems: 'center',
    borderRadius: `${radius.md}px`,
    bgcolor: alpha.magenta[8],
    color: brand.magenta[500],
  },
  text: { maxWidth: 420 },
  title: { color: brand.graphite[500], fontSize: 15, fontWeight: 900 },
  description: { mt: 0.5, color: brand.neutral[500], fontSize: 13 },
} satisfies Record<string, SxProps<Theme>>
