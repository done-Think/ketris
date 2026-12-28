'use client'

import { useContext } from 'react'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import { Alert, Box, Button, Dialog, Typography } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'

import { Link, usePathname } from '@/i18n/navigation'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'
import { LogoutToMarketplaceContext } from '@shared/lib/auth/logout-to-marketplace-context'
import { isOverdueOpenPage } from '@shared/lib/auth/overdue-access'
import { isTrialRestrictedRole } from '@shared/lib/auth/trial-expired-access'

import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/overdue-account-dialog.styles'
import { formatCalendarDay } from '../utils/calendar-day'
import { overdueReason } from '../utils/tenant-plan-state'
import { TrialExpiredPlanSummary } from './TrialExpiredPlanSummary'

export function OverdueAccountDialog() {
  const t = useTranslations('dashboard.overdueAccount')
  const planT = useTranslations('dashboard.plan')
  const format = useFormatter()
  const pathname = usePathname()
  const logout = useContext(LogoutToMarketplaceContext)
  const { data: session } = useSession()
  const role = session?.scope === 'tenant' ? session.role : undefined
  const isRestrictedRole = isTrialRestrictedRole(role)
  const isOwner = role === 'OWNER'
  const access = useTenantAccess(isRestrictedRole).data
  const suspended = access?.suspended === true
  const planQuery = useTenantPlan(isOwner && suspended)
  const plan = planQuery.data

  if (!suspended || isOverdueOpenPage(pathname, role)) return null

  const expiredDay =
    overdueReason({ accessUntil: access.accessUntil, access }) === 'EXPIRED'
      ? access.accessUntil
      : null
  const ownerMessage = expiredDay
    ? t('expiredMessage', { date: formatCalendarDay(format, expiredDay) })
    : t('ownerMessage')

  return (
    <Dialog
      open
      disableEscapeKeyDown
      fullWidth
      maxWidth="md"
      aria-labelledby="overdue-account-title"
      slotProps={{ paper: { sx: styles.paper } }}
    >
      <Box sx={styles.layout}>
        <Box sx={styles.hero}>
          <Box sx={styles.heroIcon}>
            <ErrorOutlineRounded />
          </Box>
          <Typography id="overdue-account-title" component="h2" sx={styles.title}>
            {t('title')}
          </Typography>
          <Typography sx={styles.heroMessage}>
            {isOwner ? ownerMessage : t('memberMessage')}
          </Typography>
          <Typography sx={styles.dataSafe}>{t('dataSafe')}</Typography>
        </Box>
        <Box sx={styles.side}>
          {isOwner ? (
            <>
              {planQuery.isError ? <Alert severity="error">{planT('loadError')}</Alert> : null}
              {planQuery.isPending ? <PanelSkeleton height={220} /> : null}
              {plan ? <TrialExpiredPlanSummary plan={plan} /> : null}
            </>
          ) : (
            <>
              <Typography sx={styles.overline}>{t('memberTitle')}</Typography>
              <Typography sx={styles.memberHint}>{t('memberHint')}</Typography>
            </>
          )}
          <Box sx={styles.actions}>
            {isOwner ? (
              <Button
                variant="contained"
                component={Link}
                href="/dashboard/plan"
                sx={styles.mainAction}
              >
                {t('payNow')}
              </Button>
            ) : null}
            <Button
              variant={isOwner ? 'outlined' : 'contained'}
              component={Link}
              href="/dashboard/profile"
              sx={isOwner ? undefined : styles.mainAction}
            >
              {t('profile')}
            </Button>
          </Box>
          {logout ? (
            <Button color="inherit" onClick={() => void logout()} sx={styles.signOut}>
              {t('signOut')}
            </Button>
          ) : null}
        </Box>
      </Box>
    </Dialog>
  )
}
