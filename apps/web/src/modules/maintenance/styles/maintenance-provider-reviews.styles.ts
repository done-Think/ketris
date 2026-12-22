import type { SxProps, Theme } from '@mui/material'
import { brand, maintenanceColor } from '@shared/theme/tokens'

import type { MaintenanceReviewCommentAuthor } from '../types/maintenance-provider'

export const summaryTextSx: SxProps<Theme> = { color: brand.neutral[500], fontSize: 13 }

export const headerSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: 2,
  rowGap: 1,
}

export const ringSx: SxProps<Theme> = {
  position: 'relative',
  width: 88,
  height: 88,
  flex: 'none',
}

export const ringTrackSx: SxProps<Theme> = {
  position: 'absolute',
  inset: 0,
  color: maintenanceColor.neutralBackground,
}

export function ringValueSx(alert: boolean): SxProps<Theme> {
  return {
    position: 'absolute',
    inset: 0,
    color: alert ? maintenanceColor.errorText : maintenanceColor.ratingStar,
    '& .MuiCircularProgress-circle': { strokeLinecap: 'round' },
  }
}

export const ringLabelSx: SxProps<Theme> = {
  position: 'absolute',
  inset: 0,
  display: 'grid',
  placeItems: 'center',
  fontSize: 26,
  fontWeight: 800,
}

export const headerTextSx: SxProps<Theme> = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 0.5,
  minWidth: 0,
}

export const alertChipSx: SxProps<Theme> = {
  bgcolor: maintenanceColor.errorBackground,
  color: maintenanceColor.errorText,
  fontWeight: 700,
  '& .MuiChip-icon': { color: maintenanceColor.errorText },
}

export const sectionTitleSx: SxProps<Theme> = { fontWeight: 700, mt: 1 }

export const criterionRowSx: SxProps<Theme> = {
  display: 'grid',
  gridTemplateColumns: { xs: 'auto 1fr auto', sm: 'auto minmax(140px, 200px) 1fr 40px' },
  alignItems: 'center',
  columnGap: 1.2,
  rowGap: 0.4,
}

export const criterionIconSx: SxProps<Theme> = { color: brand.neutral[500], fontSize: 20 }

export const criterionNameSx: SxProps<Theme> = { minWidth: 0, overflowWrap: 'anywhere' }

export const criterionAudienceSx: SxProps<Theme> = { color: brand.neutral[500], fontSize: 12 }

export const criterionBarSx: SxProps<Theme> = {
  gridColumn: { xs: '1 / -1', sm: 'auto' },
  gridRow: { xs: 2, sm: 'auto' },
  height: 8,
  borderRadius: 4,
  bgcolor: maintenanceColor.neutralBackground,
  '& .MuiLinearProgress-bar': { bgcolor: maintenanceColor.ratingStar, borderRadius: 4 },
}

export const criterionValueSx: SxProps<Theme> = { fontWeight: 700, textAlign: 'right' }

export const commentCardSx: SxProps<Theme> = {
  border: '1px solid',
  borderColor: 'divider',
  borderRadius: 1.5,
  p: 1.5,
}

export const commentHeaderSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: 1,
  rowGap: 0.5,
}

export function authorChipSx(author: MaintenanceReviewCommentAuthor): SxProps<Theme> {
  const colors =
    author === 'OWNER'
      ? { bgcolor: brand.magenta[50], color: brand.magenta[500] }
      : { bgcolor: maintenanceColor.infoBackground, color: maintenanceColor.infoText }
  return { ...colors, height: 22, fontSize: 12, fontWeight: 700 }
}

export const commentDateSx: SxProps<Theme> = { color: brand.neutral[500], fontSize: 12, ml: 'auto' }

export const commentTextSx: SxProps<Theme> = {
  mt: 0.8,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
}
