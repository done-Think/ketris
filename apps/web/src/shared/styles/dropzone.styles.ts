import type { SxProps, Theme } from '@mui/material'

import { alpha, brand, iconSize, radius, surface } from '@shared/theme/tokens'

export function getDropzoneStyles(isDragActive: boolean, isDragReject = false): SxProps<Theme> {
  return {
    minHeight: 150,
    border: '1px dashed',
    borderColor: isDragReject ? 'error.main' : isDragActive ? 'primary.main' : 'divider',
    borderRadius: `${radius.sm}px`,
    bgcolor: isDragReject ? alpha.error[6] : isDragActive ? alpha.magenta[6] : surface.paper,
    display: 'grid',
    placeItems: 'center',
    px: 2,
    textAlign: 'center',
    cursor: 'pointer',
  }
}

export const dropzonePromptStyles = {
  icon: { color: brand.neutral[500], fontSize: iconSize.xl },
  text: { color: brand.neutral[500], fontWeight: 900 },
  rejectText: { color: 'error.main', fontWeight: 900 },
  hint: { color: brand.neutral[500], fontSize: 13 },
  rejectHint: { color: 'error.main', fontSize: 13 },
} satisfies Record<string, SxProps<Theme>>
