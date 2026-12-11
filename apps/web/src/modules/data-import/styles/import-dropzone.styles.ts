import type { SxProps, Theme } from '@mui/material'

import { brand, iconSize } from '@shared/theme/tokens'

export const styles = {
  icon: { color: brand.neutral[500], fontSize: iconSize.xl },
  text: { color: brand.neutral[500], fontWeight: 900 },
  rejectText: { color: 'error.main', fontWeight: 900 },
  hint: { color: brand.neutral[500], fontSize: 13 },
} satisfies Record<string, SxProps<Theme>>
