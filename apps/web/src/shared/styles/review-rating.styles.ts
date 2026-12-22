import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, maintenanceColor, supportColor, surface } from '@shared/theme/tokens'
import type { ReviewCardIconTone } from '@shared/types/review-rating'

export const reviewInviteSurfaceSx = {
  background: {
    xs: `linear-gradient(180deg, ${brand.magenta[50]} 0%, ${surface.paper} 70%)`,
    sm: `linear-gradient(90deg, ${brand.magenta[50]} 0%, ${surface.paper} 50%)`,
  },
  borderColor: brand.magenta[100],
} as const

export const reviewCardBodySx: SxProps<Theme> = {
  display: 'flex',
  flexDirection: { xs: 'column', sm: 'row' },
  alignItems: { xs: 'flex-start', sm: 'center' },
  gap: { xs: 1.5, sm: 2 },
}

export const reviewCardDescriptionSx: SxProps<Theme> = {
  color: brand.neutral[500],
  fontSize: 13,
  mt: 0.4,
  overflowWrap: 'anywhere',
}

export function reviewCardIconSx(tone: ReviewCardIconTone): SxProps<Theme> {
  const colors = {
    invite: { bgcolor: surface.paper, color: brand.magenta[500] },
    done: { bgcolor: supportColor.successSoft, color: brand.semantic.success },
    closed: { bgcolor: maintenanceColor.neutralBackground, color: brand.neutral[500] },
  }[tone]
  return {
    ...colors,
    width: 44,
    height: 44,
    borderRadius: 1.5,
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    boxShadow: tone === 'invite' ? `0 2px 8px ${alpha.magenta[14]}` : 'none',
  }
}

export const reviewDaysLeftChipSx: SxProps<Theme> = {
  bgcolor: brand.magenta[50],
  color: brand.magenta[500],
  fontWeight: 700,
  '& .MuiChip-icon': { color: brand.magenta[500] },
}

export const reviewRatingSx: SxProps<Theme> = {
  '& .MuiRating-iconFilled': { color: maintenanceColor.ratingStar },
  '& .MuiRating-iconEmpty': { color: maintenanceColor.ratingStarEmpty },
  '& .MuiRating-iconHover': { color: maintenanceColor.ratingStar },
}

export const reviewScoreChipsSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 0.8,
  mt: 1,
}

export const reviewScoreChipSx: SxProps<Theme> = {
  bgcolor: maintenanceColor.ratingSoft,
  color: maintenanceColor.ratingText,
  fontWeight: 700,
  '& .MuiChip-icon': { color: maintenanceColor.ratingStar },
}

export const reviewCommentSx: SxProps<Theme> = {
  color: brand.neutral[500],
  fontSize: 13,
  fontStyle: 'italic',
  mt: 1,
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
}

export const reviewAverageColumnSx: SxProps<Theme> = {
  display: 'flex',
  flexDirection: { xs: 'row', sm: 'column' },
  alignItems: 'center',
  gap: { xs: 1.2, sm: 0.5 },
}

export const reviewAverageNumberSx: SxProps<Theme> = {
  fontSize: 30,
  fontWeight: 800,
  lineHeight: 1,
}

export const reviewDialogSubtitleSx: SxProps<Theme> = {
  color: brand.neutral[500],
  fontSize: 14,
  overflowWrap: 'anywhere',
}

export function reviewCriterionCardSx(rated: boolean): SxProps<Theme> {
  return {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 1.5,
    rowGap: 0.5,
    p: 1.2,
    my: 1,
    border: '1px solid',
    borderRadius: 1.5,
    borderColor: rated ? maintenanceColor.ratingDoneBorder : 'divider',
    bgcolor: rated ? maintenanceColor.ratingDoneBackground : surface.paper,
    transition: 'border-color .15s, background-color .15s',
  }
}

export const reviewCriterionIconSx: SxProps<Theme> = {
  width: 38,
  height: 38,
  borderRadius: 1.2,
  display: 'grid',
  placeItems: 'center',
  bgcolor: maintenanceColor.neutralBackground,
  color: brand.neutral[600],
  flex: 'none',
}

export const reviewScoreLabelSx: SxProps<Theme> = {
  color: maintenanceColor.ratingText,
  fontSize: 12,
  fontWeight: 700,
  minWidth: 72,
}

export const reviewCommentCounterSx: SxProps<Theme> = {
  color: brand.neutral[500],
  fontSize: 12,
  textAlign: 'right',
  mt: 0.5,
  mb: 1,
}
