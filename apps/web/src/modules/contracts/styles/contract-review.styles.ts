import type { SxProps, Theme } from '@mui/material'
import { mediumHeadingSx } from '@shared/styles/heading.styles'
import { reviewInviteSurfaceSx } from '@shared/styles/review-rating.styles'
import { alpha, brand, radius, shadows, surface } from '@shared/theme/tokens'

export {
  reviewAverageColumnSx as averageColumnSx,
  reviewAverageNumberSx as averageNumberSx,
  reviewCardBodySx as cardBodySx,
  reviewCardDescriptionSx as cardDescriptionSx,
  reviewCardIconSx as cardIconSx,
  reviewCommentCounterSx as commentCounterSx,
  reviewCommentSx,
  reviewCriterionCardSx as criterionCardSx,
  reviewCriterionIconSx as criterionIconSx,
  reviewDaysLeftChipSx as daysLeftChipSx,
  reviewDialogSubtitleSx as dialogSubtitleSx,
  reviewRatingSx as ratingSx,
  reviewScoreChipSx as scoreChipSx,
  reviewScoreChipsSx as scoreChipsSx,
  reviewScoreLabelSx as scoreLabelSx,
} from '@shared/styles/review-rating.styles'

export const cardSx: SxProps<Theme> = {
  bgcolor: surface.paper,
  border: '1px solid',
  borderColor: alpha.graphite[8],
  borderRadius: `${radius.sm}px`,
  boxShadow: shadows.crmCardCompact,
  p: { xs: 2, md: 2.4 },
  mb: 3,
}

export const inviteCardSx: SxProps<Theme> = { ...cardSx, ...reviewInviteSurfaceSx }

export const pendingAlertSx: SxProps<Theme> = { mt: 1.2 }

export const promptsSx: SxProps<Theme> = { display: 'grid', gap: 1.5 }

export const promptCardSx: SxProps<Theme> = { ...inviteCardSx, mb: 0 }

export const cardTextSx: SxProps<Theme> = { flex: 1, minWidth: 0 }

export const cardTitleRowSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 0.8,
}

export const cardTitleSx: SxProps<Theme> = {
  ...mediumHeadingSx,
  fontSize: 16,
  overflowWrap: 'anywhere',
}

export const inviteActionsSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: { xs: 'flex-start', sm: 'flex-end' },
  gap: 1.5,
}

export const sectionLabelSx: SxProps<Theme> = { fontWeight: 700, fontSize: 14, mt: 1 }

export const requiredCriterionSx: SxProps<Theme> = { '&:focus': { outline: 'none' } }

export const sectionHintSx: SxProps<Theme> = { color: brand.neutral[500], fontWeight: 400 }

export const requiredMarkSx: SxProps<Theme> = { color: brand.magenta[500], ml: 0.4 }

export const headlineScoreSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 1.5,
  mt: 0.5,
  mb: 1,
}

export const criterionTextSx: SxProps<Theme> = { minWidth: 0, flex: '1 1 160px' }

export const criterionLabelSx: SxProps<Theme> = { fontWeight: 700, fontSize: 14 }

export const criterionHelpSx: SxProps<Theme> = { color: brand.neutral[500], fontSize: 13 }

export const criterionScoreSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 1,
  ml: 'auto',
}

export const skippedLabelSx: SxProps<Theme> = {
  color: brand.neutral[500],
  fontSize: 12,
  minWidth: 72,
}

export const dialogContentStackSx: SxProps<Theme> = { pt: 0.5 }
