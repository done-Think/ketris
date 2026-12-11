import type { SxProps, Theme } from '@mui/material'

import { alpha, radius, surface } from '@shared/theme/tokens'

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
