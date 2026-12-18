'use client'

import { Box, Button, Stack, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { PillBadge } from '@shared/components/ui/PillBadge'
import { formatCurrency } from '@shared/lib/utils/format'

import { styles } from '../styles/tenant-subscription.styles'
import type { TenantPlanOptionsProps } from '../types/tenant-plan'

export function TenantPlanOptions({
  plans,
  subscription,
  isSubscribing,
  onSubscribe,
}: TenantPlanOptionsProps) {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const money = (value: number) => formatCurrency(value, format.number)

  return (
    <Box component="ul" aria-label={t('options.title')} sx={styles.options}>
      {plans.map((plan) => (
        <Box component="li" key={plan.accountType} sx={styles.option}>
          <DashboardPanel>
            <Stack sx={styles.optionBody}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="subtitle1" fontWeight={700}>
                  {t('accountTypeValue', { accountType: plan.accountType })}
                </Typography>
                {plan.current ? <PillBadge>{t('options.current')}</PillBadge> : null}
              </Stack>
              <Typography sx={styles.optionPrice}>
                {t('options.monthlyPrice', { price: money(plan.monthlyPrice) })}
              </Typography>
              <Typography sx={styles.optionDetail}>
                {t('options.includedUnits', {
                  unit: plan.usageUnit,
                  included: plan.includedUnits,
                })}
              </Typography>
              <Typography sx={styles.optionDetail}>
                {plan.extraUnitPrice === 0
                  ? t('noOverage')
                  : t('extraUnitPriceValue', {
                      unit: plan.usageUnit,
                      price: money(plan.extraUnitPrice),
                    })}
              </Typography>
              <Box sx={styles.optionAction}>
                {!plan.current ? (
                  <Typography sx={styles.optionDetail}>{t('options.otherAccountType')}</Typography>
                ) : subscription.active ? null : (
                  <Stack spacing={1}>
                    <Button
                      variant="contained"
                      fullWidth
                      disabled={!subscription.paymentAvailable || isSubscribing}
                      onClick={() => onSubscribe('PIX')}
                    >
                      {t('options.payWithPix')}
                    </Button>
                    <Button
                      variant="outlined"
                      fullWidth
                      disabled={!subscription.paymentAvailable || isSubscribing}
                      onClick={() => onSubscribe('CREDIT_CARD')}
                    >
                      {t('options.payWithCard')}
                    </Button>
                  </Stack>
                )}
              </Box>
            </Stack>
          </DashboardPanel>
        </Box>
      ))}
    </Box>
  )
}
