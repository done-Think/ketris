import { trialEndsAtFrom } from '@shared/contracts/platform/subscription'

import { hasPaidAccess, platformToday } from './prepaid-access'
import type { TenantAccount, TenantStatus } from '../types/tenant-account'
import type { TenantTrial } from '../types/tenant-trial'

export const TENANT_ACCOUNT_TYPES = ['INDIVIDUAL', 'BROKER', 'AGENCY'] as const

export const TENANT_STATUSES = ['TRIAL', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'CANCELED'] as const

export function resolveCanceledAt(
  current: Pick<TenantAccount, 'status' | 'canceledAt'>,
  nextStatus: TenantStatus,
  now: Date,
): Date | null {
  if (nextStatus !== 'CANCELED') return null
  if (current.status === 'CANCELED' && current.canceledAt) return current.canceledAt

  return now
}

export function resolveTrialEndsAt(
  current: Pick<TenantAccount, 'status'>,
  nextStatus: TenantStatus,
  now: Date,
): Date | undefined {
  if (nextStatus !== 'TRIAL' || current.status === 'TRIAL') return undefined

  return trialEndsAtFrom(now)
}

export function hasExpiredTrial(trial: TenantTrial, now: Date): boolean {
  return (
    !trial.billingExempt &&
    trial.status === 'TRIAL' &&
    trial.trialEndsAt !== null &&
    trial.trialEndsAt.getTime() <= now.getTime()
  )
}

export function canPublishWithAccount(account: TenantTrial, now: Date): boolean {
  if (account.status === 'ACTIVE') return hasPaidAccess(account, platformToday(now))
  return account.status === 'TRIAL' && !hasExpiredTrial(account, now)
}
