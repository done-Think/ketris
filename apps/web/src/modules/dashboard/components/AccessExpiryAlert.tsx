'use client'

import { Alert } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'

import { canAccessFeature, resolveAccessProfile } from '@shared/lib/auth/access-policy'

import { useTenantAccess } from '../hooks/use-tenant-access'
import { useTenantAccessPlan } from '../hooks/use-tenant-access-plan'
import { useTenantPlan } from '../hooks/use-tenant-plan'
import { daysUntilCalendarDay } from '../utils/calendar-day'
import { tenantPlanState } from '../utils/tenant-plan-state'

export function AccessExpiryAlert() {
  const t = useTranslations('dashboard.plan.alerts')
  const { data: session } = useSession()
  const visible = canAccessFeature(
    resolveAccessProfile(session?.role, session?.accountType),
    'plan',
  )
  const plan = useTenantPlan(visible).data
  const subscription = useTenantAccessPlan(visible).data
  const accessQuery = useTenantAccess(visible)

  if (!plan || !subscription || accessQuery.isPending) return null
  const state = tenantPlanState({
    billingExempt: plan.billingExempt,
    subscription,
    access: accessQuery.data,
  })
  if (state !== 'EXPIRING' || !subscription.accessUntil) return null

  return (
    <Alert severity="warning">
      {t('accessExpiring', { days: daysUntilCalendarDay(subscription.accessUntil, new Date()) })}
    </Alert>
  )
}
