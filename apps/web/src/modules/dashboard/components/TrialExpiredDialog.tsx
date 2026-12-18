'use client'

import { useContext } from 'react'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'
import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'

import { Link, usePathname } from '@/i18n/navigation'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'
import { LogoutToMarketplaceContext } from '@shared/lib/auth/logout-to-marketplace-context'
import { formatCurrency } from '@shared/lib/utils/format'

import { trialExpiredAllowedPaths, trialExpiredBlockedRoles } from '../config/trial-access'
import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/trial-expired-dialog.styles'
import { buildTenantPlanFields } from '../utils/build-tenant-plan-fields'

export function TrialExpiredDialog() {
  const t = useTranslations('dashboard.trialExpired')
  const planT = useTranslations('dashboard.plan')
  const format = useFormatter()
  const pathname = usePathname()
  const logout = useContext(LogoutToMarketplaceContext)
  const { data: session } = useSession()
  const role = session?.scope === 'tenant' ? session.role : undefined
  const isBlockedRole = trialExpiredBlockedRoles.some((blocked) => blocked === role)
  const isOwner = role === 'OWNER'
  const access = useTenantAccess(isBlockedRole).data
  const trialExpired = access?.trialExpired === true
  const planQuery = useTenantPlan(isOwner && trialExpired)
  const plan = planQuery.data
  const isAllowedPath = trialExpiredAllowedPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )

  if (!trialExpired || isAllowedPath || !access.trialEndsAt) return null

  const endedOn = format.dateTime(new Date(access.trialEndsAt), { dateStyle: 'short' })
  const money = (value: number) => formatCurrency(value, format.number)

  return (
    <Dialog
      open
      disableEscapeKeyDown
      fullWidth
      maxWidth="sm"
      aria-labelledby="trial-expired-title"
      slotProps={{ paper: { sx: styles.paper } }}
    >
      <DialogTitle id="trial-expired-title" sx={styles.dialogTitle}>
        {t('title')}
      </DialogTitle>
      <DialogContent sx={styles.dialogContent}>
        <Typography sx={styles.message}>
          {isOwner ? t('ownerMessage', { date: endedOn }) : t('memberMessage', { date: endedOn })}
        </Typography>
        {isOwner ? (
          <>
            <Typography sx={styles.planTitle}>{t('planTitle')}</Typography>
            {planQuery.isError ? <Alert severity="error">{planT('loadError')}</Alert> : null}
            {planQuery.isPending ? <PanelSkeleton height={140} /> : null}
            {plan ? (
              <Box component="dl" sx={styles.fields}>
                {buildTenantPlanFields({ plan, t: planT, money }).map(({ label, value }) => (
                  <Box key={label}>
                    <Typography component="dt" sx={styles.label}>
                      {label}
                    </Typography>
                    <Typography component="dd" sx={styles.value}>
                      {value}
                    </Typography>
                  </Box>
                ))}
              </Box>
            ) : null}
          </>
        ) : null}
      </DialogContent>
      <DialogActions sx={styles.dialogActions}>
        {logout ? (
          <Button color="inherit" onClick={() => void logout()}>
            {t('signOut')}
          </Button>
        ) : null}
        <Button variant="outlined" component={Link} href="/dashboard/profile">
          {t('profile')}
        </Button>
        {isOwner ? (
          <Button variant="contained" component={Link} href="/dashboard/plan">
            {t('viewPlan')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
