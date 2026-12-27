import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, supportColor } from '@shared/theme/tokens'
import type { ReviewChipTone } from '@shared/types/review-list'

const reviewChipTones: Record<ReviewChipTone, { bgcolor: string; color: string }> = {
  success: { bgcolor: supportColor.successSoft, color: brand.semantic.success },
  warning: { bgcolor: supportColor.warningSoft, color: brand.semantic.warning },
  error: { bgcolor: supportColor.errorSoft, color: brand.semantic.error },
  neutral: { bgcolor: alpha.graphite[8], color: brand.graphite[400] },
}

const reviewChipBase = { height: 24, fontSize: 12, fontWeight: 700, maxWidth: '100%' }

export function getReviewChipStyles(tone: ReviewChipTone): SxProps<Theme> {
  return { ...reviewChipBase, ...reviewChipTones[tone] }
}
