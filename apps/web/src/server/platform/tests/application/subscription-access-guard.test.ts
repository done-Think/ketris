import { describe, expect, it, vi } from 'vitest'

import { SubscriptionAccessGuard } from '../../application/subscription-access-guard'
import { SubscriptionRequiredError } from '../../domain/errors'
import type { TenantTrial } from '../../types/tenant-trial'

const now = new Date('2026-12-19T12:00:00.000Z')

function createGuard(account: TenantTrial | null) {
  return new SubscriptionAccessGuard({ findTrial: vi.fn().mockResolvedValue(account) }, () => now)
}

describe('SubscriptionAccessGuard', () => {
  it.each<[string, TenantTrial]>([
    [
      'an active account with valid access',
      {
        status: 'ACTIVE',
        trialEndsAt: null,
        accessUntil: new Date('2026-12-19T00:00:00.000Z'),
        billingExempt: false,
      },
    ],
    [
      'an exempt active account without an access date',
      { status: 'ACTIVE', trialEndsAt: null, accessUntil: null, billingExempt: true },
    ],
    [
      'a paid account whose trial date has passed',
      {
        status: 'ACTIVE',
        trialEndsAt: new Date('2026-12-01T12:00:00.000Z'),
        accessUntil: new Date('2027-01-01T00:00:00.000Z'),
        billingExempt: false,
      },
    ],
    [
      'a trial that has not ended',
      {
        status: 'TRIAL',
        trialEndsAt: new Date('2026-12-19T12:00:00.001Z'),
        accessUntil: null,
        billingExempt: false,
      },
    ],
    [
      'a billing-exempt account whose trial has ended',
      { status: 'TRIAL', trialEndsAt: now, accessUntil: null, billingExempt: true },
    ],
    [
      'a trial without an end date',
      { status: 'TRIAL', trialEndsAt: null, accessUntil: null, billingExempt: false },
    ],
  ])('lets %s publish', async (_, account) => {
    await expect(createGuard(account).assertCanPublish('t1')).resolves.toBeUndefined()
  })

  it.each<[string, TenantTrial | null]>([
    [
      'a trial that ends now',
      { status: 'TRIAL', trialEndsAt: now, accessUntil: null, billingExempt: false },
    ],
    [
      'a suspended account',
      { status: 'SUSPENDED', trialEndsAt: null, accessUntil: null, billingExempt: false },
    ],
    [
      'an active account whose access expired',
      {
        status: 'ACTIVE',
        trialEndsAt: null,
        accessUntil: new Date('2026-12-18T00:00:00.000Z'),
        billingExempt: false,
      },
    ],
    [
      'an active account without an access date',
      { status: 'ACTIVE', trialEndsAt: null, accessUntil: null, billingExempt: false },
    ],
    [
      'a canceled account',
      { status: 'CANCELED', trialEndsAt: null, accessUntil: null, billingExempt: false },
    ],
    ['an account that is not found', null],
  ])('asks for a subscription from %s', async (_, account) => {
    await expect(createGuard(account).assertCanPublish('t1')).rejects.toThrow(
      SubscriptionRequiredError,
    )
  })
})
