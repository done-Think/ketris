'use client'

import { Box, Stack, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { PillBadge } from '@shared/components/ui/PillBadge'
import { formatCurrency } from '@shared/lib/utils/format'

import { styles } from '../styles/tenant-plan-options.styles'
import type { TenantPlanOptionsProps } from '../types/tenant-plan'

export function TenantPlanOptions({ plans }: TenantPlanOptionsProps) {
  const t = useTranslations('dashboard.plan')
  const trialT = useTranslations('dashboard.trialExpired')
  const format = useFormatter()
  const money = (value: number) => formatCurrency(value, format.number)

  return (
    <DashboardPanel>
      <Box component="ul" aria-label={t('options.title')} sx={styles.options}>
        {plans.map((plan) => (
          <Box
            component="li"
            key={plan.accountType}
            sx={[styles.option, plan.current && styles.currentOption]}
          >
            <Stack direction="row" sx={styles.optionHeader}>
              <Typography sx={styles.optionName}>
                {t('accountTypeValue', { accountType: plan.accountType })}
              </Typography>
              {plan.current ? (
                <PillBadge>{t('options.current')}</PillBadge>
              ) : (
                <Typography sx={styles.optionDetail}>{t('options.otherAccountType')}</Typography>
              )}
            </Stack>
            <Typography sx={styles.optionPrice}>
              {money(plan.monthlyPrice)}
              <Box component="span" sx={styles.perMonth}>
                {trialT('perMonth')}
              </Box>
            </Typography>
            <Typography sx={styles.optionUnits}>
              {t('options.includedUnits', { unit: plan.usageUnit, included: plan.includedUnits })}
            </Typography>
            <Typography sx={styles.optionDetail}>
              {plan.extraUnitPrice === 0
                ? t('noOverage')
                : t('extraUnitPriceValue', {
                    unit: plan.usageUnit,
                    price: money(plan.extraUnitPrice),
                  })}
            </Typography>
          </Box>
        ))}
      </Box>
    </DashboardPanel>
  )
}
