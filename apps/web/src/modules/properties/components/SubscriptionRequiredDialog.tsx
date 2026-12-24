'use client'

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link as MuiLink,
  Typography,
} from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'

import { styles } from '../styles/subscription-required-dialog.styles'
import type { SubscriptionRequiredDialogProps } from '../types/dashboard-property'

export function SubscriptionRequiredDialog({
  propertyId,
  onClose,
  renderSubscriptionActivation,
}: SubscriptionRequiredDialogProps) {
  const t = useTranslations('properties.subscriptionDialog')
  const { data: session } = useSession()
  const canSubscribe = session?.role === 'OWNER'

  if (canSubscribe && renderSubscriptionActivation)
    return renderSubscriptionActivation({ open: propertyId !== null, onClose })

  return (
    <Dialog
      open={propertyId !== null}
      onClose={onClose}
      aria-labelledby="subscription-dialog-title"
    >
      <DialogTitle id="subscription-dialog-title">{t('title')}</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary">
          {canSubscribe ? t('ownerDescription') : t('brokerDescription')}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('close')}</Button>
        {canSubscribe && propertyId ? (
          <MuiLink
            component={Link}
            href={{ pathname: '/dashboard/plan', query: { property: propertyId } }}
            underline="none"
            sx={styles.viewPlans}
          >
            {t('viewPlans')}
          </MuiLink>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
