import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, iconSize, radius, reviewColor, supportColor } from '@shared/theme/tokens'

import type { AgendaVisitReviewInvitationState } from '../types/agenda-event'

const stateColors: Record<AgendaVisitReviewInvitationState, { bgcolor: string; color: string }> = {
  OPEN: { bgcolor: supportColor.warningSoft, color: brand.semantic.warning },
  REVIEWED: { bgcolor: supportColor.successSoft, color: brand.semantic.success },
  CLOSED: { bgcolor: brand.neutral[50], color: brand.neutral[600] },
}

export const styles = {
  card: {
    border: '1px solid',
    borderColor: alpha.graphite[8],
    borderRadius: `${radius.sm}px`,
    p: 1.6,
  } satisfies SxProps<Theme>,
  header: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 1,
    mb: 0.8,
  } satisfies SxProps<Theme>,
  icon: { color: reviewColor.star, fontSize: iconSize.lg } satisfies SxProps<Theme>,
  title: { color: brand.graphite[500], fontSize: 15, fontWeight: 900 } satisfies SxProps<Theme>,
  state: (state: AgendaVisitReviewInvitationState): SxProps<Theme> => ({
    ...stateColors[state],
    borderRadius: `${radius.full}px`,
    fontSize: 12,
    fontWeight: 800,
    px: 1,
    py: 0.2,
  }),
  text: {
    color: brand.neutral[600],
    fontSize: 14,
    lineHeight: 1.5,
    overflowWrap: 'anywhere',
  } satisfies SxProps<Theme>,
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 1,
    mt: 1.4,
    '& .MuiButton-root': { flex: { xs: '1 1 100%', sm: '0 0 auto' } },
  } satisfies SxProps<Theme>,
  actionIcon: { fontSize: iconSize.md } satisfies SxProps<Theme>,
}
