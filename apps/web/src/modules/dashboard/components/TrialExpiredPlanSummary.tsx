'use client'

import { Box, Divider, LinearProgress, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { formatCurrency } from '@shared/lib/utils/format'

import { styles } from '../styles/trial-expired-dialog.styles'
import type { TrialExpiredPlanSummaryProps } from '../types/tenant-plan'

export function TrialExpiredPlanSummary({
  plan,
  hideTitle = false,
  chargedPrice,
}: TrialExpiredPlanSummaryProps) {
  const t = useTranslations('dashboard.trialExpired')
  const planT = useTranslations('dashboard.plan')
  const format = useFormatter()
  const money = (value: number) => formatCurrency(value, format.number)
  const { capacity, monthlyCharge } = plan
  const unit = capacity.usageUnit
  const total = chargedPrice ?? monthlyCharge?.total ?? plan.monthlyPrice
  const extraUnits = chargedPrice === undefined ? (monthlyCharge?.extraUnits ?? 0) : 0
  const usagePercent =
    capacity.includedUnits > 0 ? Math.min(100, (capacity.used / capacity.includedUnits) * 100) : 100

  return (
    <>
      {hideTitle ? null : <Typography sx={styles.overline}>{t('planTitle')}</Typography>}
      <Typography sx={styles.accountType}>
        {planT('accountTypeValue', { accountType: plan.accountType })}
      </Typography>
      <Typography component="p" sx={styles.price}>
        {money(total)}
        <Box component="span" sx={styles.perMonth}>
          {t('perMonth')}
        </Box>
      </Typography>
      <Box component="dl" sx={styles.rows}>
        <Box sx={styles.row}>
          <Typography component="dt" sx={styles.rowLabel}>
            {planT('fields.monthlyPrice')}
          </Typography>
          <Typography component="dd" sx={styles.rowValue}>
            {money(plan.monthlyPrice)}
          </Typography>
        </Box>
        <Box sx={styles.row}>
          <Typography component="dt" sx={styles.rowLabel}>
            {t('extraUnitLabel', { unit })}
          </Typography>
          <Typography component="dd" sx={styles.rowValue}>
            {capacity.blocksOverage
              ? t('extraNotAllowed')
              : t('extraUnitEach', { price: money(plan.extraUnitPrice) })}
          </Typography>
        </Box>
        {extraUnits > 0 ? (
          <Box sx={styles.row}>
            <Typography component="dt" sx={styles.rowLabel}>
              {t('extrasThisMonth')}
            </Typography>
            <Typography component="dd" sx={styles.rowValue}>
              {t('extrasValue', { count: extraUnits, price: money(plan.extraUnitPrice) })}
            </Typography>
          </Box>
        ) : null}
        <Divider sx={styles.divider} />
        <Box sx={styles.row}>
          <Typography component="dt" sx={styles.rowLabel}>
            {t('usageLabel', { unit })}
          </Typography>
          <Typography component="dd" sx={styles.rowValue}>
            {t('usageValue', { used: capacity.used, included: capacity.includedUnits })}
          </Typography>
        </Box>
      </Box>
      <LinearProgress
        variant="determinate"
        value={usagePercent}
        color={capacity.state === 'AVAILABLE' ? 'primary' : 'warning'}
        aria-label={t('usageLabel', { unit })}
        sx={styles.usageBar}
      />
    </>
  )
}
