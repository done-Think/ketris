'use client'

import { Box, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { dataSafeNoticeStates, tenantPlanStateIcons } from '../config/tenant-plan-state'
import { styles } from '../styles/trial-expired-dialog.styles'
import type { TenantPlanHeroProps } from '../types/tenant-plan'

export function TenantPlanHero({ state, trialEndsAt }: TenantPlanHeroProps) {
  const t = useTranslations('dashboard.plan.hero')
  const trialT = useTranslations('dashboard.trialExpired')
  const format = useFormatter()
  const Icon = tenantPlanStateIcons[state]
  const date = trialEndsAt ? format.dateTime(new Date(trialEndsAt), { dateStyle: 'short' }) : ''

  return (
    <Box sx={styles.hero}>
      <Box sx={styles.heroIcon}>
        <Icon />
      </Box>
      <Typography component="h2" sx={styles.title}>
        {t(`${state}.title`)}
      </Typography>
      <Typography sx={styles.heroMessage}>{t(`${state}.message`, { date })}</Typography>
      {dataSafeNoticeStates.includes(state) ? (
        <Typography sx={styles.dataSafe}>{trialT('dataSafe')}</Typography>
      ) : null}
    </Box>
  )
}
