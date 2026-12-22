import type { SxProps, Theme } from '@mui/material'
import { reviewInviteSurfaceSx } from '@shared/styles/review-rating.styles'
import { brand } from '@shared/theme/tokens'

import { cardSx } from './maintenance-ticket-detail.styles'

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

export const inviteCardSx: SxProps<Theme> = { ...cardSx, ...reviewInviteSurfaceSx }

export const cardTextSx: SxProps<Theme> = { flex: 1, minWidth: 0 }

export const inviteActionsSx: SxProps<Theme> = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: { xs: 'flex-start', sm: 'flex-end' },
  gap: 0.8,
}

export const dialogHeaderSx: SxProps<Theme> = { display: 'flex', alignItems: 'center', gap: 1.5 }

export const criterionTextSx: SxProps<Theme> = { minWidth: 0, flex: '1 1 160px' }

export const criterionLabelSx: SxProps<Theme> = { fontWeight: 700, fontSize: 14 }

export const criterionHelpSx: SxProps<Theme> = { color: brand.neutral[500], fontSize: 13 }

export const criterionScoreSx: SxProps<Theme> = { display: 'flex', alignItems: 'center', gap: 1 }

export const criterionErrorSx: SxProps<Theme> = { flexBasis: '100%', mx: 0 }

export const dialogContentStackSx: SxProps<Theme> = { pt: 0.5 }
