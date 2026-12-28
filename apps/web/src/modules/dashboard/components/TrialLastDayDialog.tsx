'use client'

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'
import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

import { canAccessFeature, resolveAccessProfile } from '@shared/lib/auth/access-policy'
import { formatCurrency } from '@shared/lib/utils/format'

import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantAccessPlan } from '../hooks/use-tenant-access-plan'
import { useTrialLastDayDismissal } from '../hooks/use-trial-last-day-dismissal'
import { styles } from '../styles/trial-last-day-dialog.styles'
import { isTrialLastDay, trialEndDay } from '../utils/calendar-day'
import { AccessPaymentDialog } from './AccessPaymentDialog'

export function TrialLastDayDialog() {
  const t = useTranslations('dashboard.plan')
  const format = useFormatter()
  const { data: session } = useSession()
  const canPay = canAccessFeature(resolveAccessProfile(session?.role, session?.accountType), 'plan')
  const access = useTenantAccess(canPay).data
  const subscription = useTenantAccessPlan(canPay).data
  const lastDay = trialEndDay(access) ?? ''
  const [dismissed, dismiss] = useTrialLastDayDismissal(session?.tenantId ?? '', lastDay)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [hiddenForView, setHiddenForView] = useState(false)
  const open =
    canPay &&
    !dismissed &&
    !hiddenForView &&
    Boolean(access && subscription) &&
    isTrialLastDay(access, subscription, new Date())

  const pay = () => {
    setHiddenForView(true)
    setPaymentOpen(true)
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={dismiss}
        fullWidth
        maxWidth="xs"
        aria-labelledby="trial-last-day-title"
      >
        <DialogTitle id="trial-last-day-title">{t('trialLastDay.title')}</DialogTitle>
        <DialogContent sx={styles.content}>
          <Typography sx={styles.message}>{t('trialLastDay.message')}</Typography>
          {subscription ? (
            <Typography sx={styles.price}>
              {t('options.monthlyPrice', {
                price: formatCurrency(subscription.monthlyPrice, format.number),
              })}
            </Typography>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={dismiss}>{t('trialLastDay.keepUsing')}</Button>
          <Button variant="contained" onClick={pay}>
            {t('payOneMonth')}
          </Button>
        </DialogActions>
      </Dialog>
      <AccessPaymentDialog open={paymentOpen} onClose={() => setPaymentOpen(false)} />
    </>
  )
}
