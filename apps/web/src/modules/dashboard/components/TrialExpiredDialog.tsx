'use client'

import { useContext } from 'react'
import HourglassBottomRounded from '@mui/icons-material/HourglassBottomRounded'
import { Alert, Box, Button, Dialog, Typography } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'

import { Link, usePathname } from '@/i18n/navigation'
import { PanelSkeleton } from '@shared/components/ui/PanelSkeleton'
import { LogoutToMarketplaceContext } from '@shared/lib/auth/logout-to-marketplace-context'

import { trialExpiredAllowedPaths, trialExpiredBlockedRoles } from '../config/trial-access'
import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { styles } from '../styles/trial-expired-dialog.styles'
import { TrialExpiredPlanSummary } from './TrialExpiredPlanSummary'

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

  return (
    <Dialog
      open
      disableEscapeKeyDown
      fullWidth
      maxWidth="md"
      aria-labelledby="trial-expired-title"
      slotProps={{ paper: { sx: styles.paper } }}
    >
      <Box sx={styles.layout}>
        <Box sx={styles.hero}>
          <Box sx={styles.heroIcon}>
            <HourglassBottomRounded />
          </Box>
          <Typography id="trial-expired-title" component="h2" sx={styles.title}>
            {t('title')}
          </Typography>
          <Typography sx={styles.heroMessage}>
            {isOwner ? t('ownerMessage', { date: endedOn }) : t('memberMessage', { date: endedOn })}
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
                {t('activatePlan')}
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
