'use client'

import { Alert, Link as MuiLink } from '@mui/material'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'

import { styles } from '../styles/tenant-subscription.styles'
import type { TenantSubscriptionStatusProps } from '../types/tenant-plan'

export function TenantSubscriptionStatus({
  subscription,
  returnPropertyId,
}: TenantSubscriptionStatusProps) {
  const t = useTranslations('dashboard.plan.subscription')
  const returnAction = returnPropertyId ? (
    <MuiLink
      component={Link}
      href={{ pathname: '/dashboard/properties/[id]', params: { id: returnPropertyId } }}
      color="inherit"
      underline="always"
      sx={styles.backToProperty}
    >
      {t('backToProperty')}
    </MuiLink>
  ) : undefined

  if (subscription.active)
    return (
      <Alert severity="success" action={returnAction}>
        {t('active')}
      </Alert>
    )
  if (!subscription.paymentAvailable)
    return (
      <Alert severity="warning" action={returnAction}>
        {t('paymentUnavailable')}
      </Alert>
    )

  return (
    <Alert severity="info" action={returnAction}>
      {subscription.status === 'PENDING' ? t('pending') : t('required')}
    </Alert>
  )
}
