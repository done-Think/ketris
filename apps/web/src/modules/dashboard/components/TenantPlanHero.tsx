'use client'

import { Box, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { dataSafeNoticeStates, tenantPlanStateIcons } from '../config/tenant-plan-state'
import { styles } from '../styles/trial-expired-dialog.styles'
import type { OverdueReason, TenantPlanHeroProps } from '../types/tenant-plan'
import { formatCalendarDay } from '../utils/calendar-day'

const overdueHeroKeys = {
  EXPIRED: 'OVERDUE_EXPIRED',
  TRIAL_ENDED: 'TRIAL_ENDED',
  MANUAL: 'OVERDUE',
} as const satisfies Record<OverdueReason, string>

export function TenantPlanHero({ state, day, reason = 'MANUAL' }: TenantPlanHeroProps) {
  const t = useTranslations('dashboard.plan.hero')
  const trialT = useTranslations('dashboard.trialExpired')
  const format = useFormatter()
  const Icon = tenantPlanStateIcons[state]
  const heroKey = state === 'OVERDUE' ? overdueHeroKeys[reason] : state
  const date = day ? formatCalendarDay(format, day) : ''

  return (
    <Box sx={styles.hero}>
      <Box sx={styles.heroIcon}>
        <Icon />
      </Box>
      <Typography component="h2" sx={styles.title}>
        {t(`${heroKey}.title`)}
      </Typography>
      <Typography sx={styles.heroMessage}>{t(`${heroKey}.message`, { date })}</Typography>
      {dataSafeNoticeStates.includes(state) ? (
        <Typography sx={styles.dataSafe}>{trialT('dataSafe')}</Typography>
      ) : null}
    </Box>
  )
}
