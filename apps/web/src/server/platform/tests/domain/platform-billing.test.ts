import { describe, expect, it } from 'vitest'

import { calculateChurnRate, summarizeBilling } from '../../domain/platform-billing'
import type { MonthlyCharge } from '../../types/platform-plan'
import type { ChargedPlatformTenant } from '../../types/platform-tenant'
import type { TenantAccountType, TenantStatus } from '../../types/tenant-account'
import { groupStatusChangesByTenant } from '../../domain/tenant-status-history'
import type { TenantStatusChange } from '../../types/tenant-status-history'

// Instants are UTC; São Paulo is UTC-3, so October 2026 there runs from 2026-10-01T03:00Z
// (inclusive) to 2026-11-01T03:00Z (exclusive).
const octoberReference = new Date('2026-10-15T15:00:00.000Z')
const septemberReference = new Date('2026-09-15T15:00:00.000Z')
const longAgo = new Date('2026-01-10T12:00:00.000Z')

function charge(total: number): MonthlyCharge {
  return {
    usageUnit: 'PROPERTIES',
    usage: 0,
    includedUnits: 10,
    extraUnits: 0,
    basePrice: total,
    extraAmount: 0,
    total,
  }
}

function tenant(
  id: string,
  status: TenantStatus,
  options: { accountType?: TenantAccountType; total?: number | null; createdAt?: string } = {},
): ChargedPlatformTenant {
  const total = options.total === undefined ? 100 : options.total

  return {
    id,
    name: `Tenant ${id}`,
    slug: `tenant-${id}`,
    accountType: options.accountType ?? 'AGENCY',
    status,
    canceledAt: null,
    accessUntil: null,
    billingExempt: false,
    createdAt: options.createdAt ? new Date(options.createdAt) : longAgo,
    monthlyCharge: total === null ? null : charge(total),
  }
}

function change(
  tenantId: string,
  fromStatus: TenantStatus,
  toStatus: TenantStatus,
  changedAt: string,
): TenantStatusChange {
  return { tenantId, fromStatus, toStatus, changedAt: new Date(changedAt) }
}

function churn(
  tenants: ChargedPlatformTenant[],
  changes: TenantStatusChange[],
  referenceDate = octoberReference,
) {
  const { canceledThisMonth, churnBaseAccounts, churnRate } = summarizeBilling(
    tenants,
    groupStatusChangesByTenant(changes),
    referenceDate,
  )

  return { canceledThisMonth, churnBaseAccounts, churnRate }
}

describe('summarizeBilling', () => {
  it('keeps blocked accounts out of the active base and MRR', () => {
    const summary = summarizeBilling(
      [tenant('a', 'ACTIVE', { total: 100 }), tenant('b', 'BLOCKED', { total: 100 })],
      new Map(),
      octoberReference,
    )

    expect(summary).toMatchObject({ mrr: 100, payingAccounts: 1, suspendedAccounts: 0 })
  })

  it('adds only active accounts to the MRR, in cents, and splits it by account type', () => {
    const summary = summarizeBilling(
      [
        tenant('a', 'ACTIVE', { total: 199.99 }),
        tenant('b', 'ACTIVE', { total: 259.96 }),
        tenant('c', 'ACTIVE', { accountType: 'BROKER', total: 0.1 }),
        tenant('d', 'ACTIVE', { accountType: 'BROKER', total: 0.2 }),
        tenant('e', 'TRIAL', { accountType: 'BROKER', total: 99.99 }),
        tenant('f', 'SUSPENDED', { accountType: 'INDIVIDUAL', total: 49.99 }),
        tenant('renters', 'ACTIVE', { total: null }),
      ],
      new Map(),
      octoberReference,
    )

    expect(summary.mrr).toBe(460.25)
    expect(summary).toMatchObject({ payingAccounts: 4, trialAccounts: 1, suspendedAccounts: 1 })
    expect(summary.byAccountType).toEqual([
      { accountType: 'INDIVIDUAL', activeAccounts: 0, mrr: 0 },
      { accountType: 'BROKER', activeAccounts: 2, mrr: 0.3 },
      { accountType: 'AGENCY', activeAccounts: 2, mrr: 459.95 },
    ])
  })

  describe('churn base (paying accounts at 00:00 on day 1)', () => {
    it('counts only accounts that were ACTIVE; trial and suspended accounts stay out of the base', () => {
      expect(
        churn(
          [
            tenant('active', 'ACTIVE'),
            tenant('trial', 'TRIAL'),
            tenant('suspended', 'SUSPENDED'),
            tenant('renters', 'ACTIVE', { total: null }),
          ],
          [],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 1, churnRate: 0 })
    })

    it('rebuilds the day 1 status from the history, not from the current status', () => {
      expect(
        churn(
          [
            // Paying on October 1st, suspended since then: still in the base.
            tenant('suspended-later', 'SUSPENDED'),
            // Trial on October 1st, paying since then: not in the base.
            tenant('activated-later', 'ACTIVE'),
          ],
          [
            change('suspended-later', 'ACTIVE', 'SUSPENDED', '2026-10-05T12:00:00.000Z'),
            change('activated-later', 'TRIAL', 'ACTIVE', '2026-10-05T12:00:00.000Z'),
          ],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 1, churnRate: 0 })
    })

    it('leaves out accounts created in the month, even if they cancelled in the month', () => {
      expect(
        churn(
          [tenant('new', 'CANCELED', { createdAt: '2026-10-02T12:00:00.000Z' })],
          [change('new', 'ACTIVE', 'CANCELED', '2026-10-10T12:00:00.000Z')],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 0, churnRate: null })
    })

    it('leaves out accounts created at exactly 00:00 on day 1 (already the new month)', () => {
      expect(
        churn([tenant('midnight', 'ACTIVE', { createdAt: '2026-10-01T03:00:00.000Z' })], []),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 0, churnRate: null })
    })

    it('never counts the renters system tenant, even with history', () => {
      expect(
        churn(
          [tenant('renters', 'CANCELED', { total: null }), tenant('a', 'ACTIVE')],
          [change('renters', 'ACTIVE', 'CANCELED', '2026-10-03T12:00:00.000Z')],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 1, churnRate: 0 })
    })
  })

  describe('cancellations and reactivations', () => {
    it('counts accounts that were in the base and cancelled in the month', () => {
      expect(
        churn(
          [
            tenant('a', 'ACTIVE'),
            tenant('b', 'ACTIVE'),
            tenant('c', 'ACTIVE'),
            tenant('x', 'CANCELED'),
          ],
          [change('x', 'ACTIVE', 'CANCELED', '2026-10-05T12:00:00.000Z')],
        ),
      ).toEqual({ canceledThisMonth: 1, churnBaseAccounts: 4, churnRate: 1 / 4 })
    })

    it('cancelling and reactivating in the same month is still churn of the month', () => {
      const tenants = [tenant('a', 'ACTIVE'), tenant('x', 'ACTIVE')]
      const canceled = [change('x', 'ACTIVE', 'CANCELED', '2026-10-05T12:00:00.000Z')]
      const reactivated = [
        ...canceled,
        change('x', 'CANCELED', 'ACTIVE', '2026-10-08T12:00:00.000Z'),
      ]

      const beforeReactivation = churn(
        tenants.map((t) => (t.id === 'x' ? { ...t, status: 'CANCELED' as const } : t)),
        canceled,
      )
      const afterReactivation = churn(tenants, reactivated)

      expect(afterReactivation).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 2,
        churnRate: 1 / 2,
      })
      expect(afterReactivation).toEqual(beforeReactivation)
    })

    it('cancelling, reactivating and cancelling again in the same month counts only once', () => {
      expect(
        churn(
          [tenant('a', 'ACTIVE'), tenant('x', 'CANCELED')],
          [
            change('x', 'ACTIVE', 'CANCELED', '2026-10-03T12:00:00.000Z'),
            change('x', 'CANCELED', 'ACTIVE', '2026-10-06T12:00:00.000Z'),
            change('x', 'ACTIVE', 'CANCELED', '2026-10-20T12:00:00.000Z'),
          ],
        ),
      ).toEqual({ canceledThisMonth: 1, churnBaseAccounts: 2, churnRate: 1 / 2 })
    })

    it('reactivating this month neither erases the churn of last month nor changes the base of this month', () => {
      // Canceled in September and reactivated in October: the case raised in the review.
      const tenants = [tenant('a', 'ACTIVE'), tenant('x', 'ACTIVE')]
      const changes = [
        change('x', 'ACTIVE', 'CANCELED', '2026-09-20T12:00:00.000Z'),
        change('x', 'CANCELED', 'ACTIVE', '2026-10-10T12:00:00.000Z'),
      ]
      const septemberBeforeReactivation = churn(
        [tenant('a', 'ACTIVE'), tenant('x', 'CANCELED')],
        changes.slice(0, 1),
        septemberReference,
      )

      expect(churn(tenants, changes, septemberReference)).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 2,
        churnRate: 1 / 2,
      })
      expect(churn(tenants, changes, septemberReference)).toEqual(septemberBeforeReactivation)
      // On October 1st it was canceled, so it is not part of October's base.
      expect(churn(tenants, changes)).toEqual({
        canceledThisMonth: 0,
        churnBaseAccounts: 1,
        churnRate: 0,
      })
    })

    it('cancelled and reactivated last month, and active this month, is not churn of this month', () => {
      const changes = [
        change('x', 'ACTIVE', 'CANCELED', '2026-09-05T12:00:00.000Z'),
        change('x', 'CANCELED', 'ACTIVE', '2026-09-25T12:00:00.000Z'),
      ]

      expect(churn([tenant('a', 'ACTIVE'), tenant('x', 'ACTIVE')], changes)).toEqual({
        canceledThisMonth: 0,
        churnBaseAccounts: 2,
        churnRate: 0,
      })
    })

    it('reactivated last month and cancelled again this month is churn of this month', () => {
      const changes = [
        change('x', 'ACTIVE', 'CANCELED', '2026-09-05T12:00:00.000Z'),
        change('x', 'CANCELED', 'ACTIVE', '2026-09-25T12:00:00.000Z'),
        change('x', 'ACTIVE', 'CANCELED', '2026-10-12T12:00:00.000Z'),
      ]

      expect(churn([tenant('x', 'CANCELED')], changes)).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 1,
        churnRate: 1,
      })
      // September keeps its own cancellation.
      expect(churn([tenant('x', 'CANCELED')], changes, septemberReference)).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 1,
        churnRate: 1,
      })
    })

    it('cancelled last month, then reactivated and cancelled again this month, is not counted (it was not paying on day 1)', () => {
      expect(
        churn(
          [tenant('a', 'ACTIVE'), tenant('x', 'CANCELED')],
          [
            change('x', 'ACTIVE', 'CANCELED', '2026-09-20T12:00:00.000Z'),
            change('x', 'CANCELED', 'ACTIVE', '2026-10-03T12:00:00.000Z'),
            change('x', 'ACTIVE', 'CANCELED', '2026-10-20T12:00:00.000Z'),
          ],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 1, churnRate: 0 })
    })

    it('suspending is not churn; cancelling an account already suspended on day 1 is not either', () => {
      expect(
        churn(
          [
            tenant('a', 'ACTIVE'),
            tenant('suspended-now', 'SUSPENDED'),
            tenant('was-suspended', 'CANCELED'),
          ],
          [
            change('suspended-now', 'ACTIVE', 'SUSPENDED', '2026-10-04T12:00:00.000Z'),
            change('was-suspended', 'ACTIVE', 'SUSPENDED', '2026-09-10T12:00:00.000Z'),
            change('was-suspended', 'SUSPENDED', 'CANCELED', '2026-10-04T12:00:00.000Z'),
          ],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 2, churnRate: 0 })
    })

    it('paying on day 1, then suspended and cancelled in the month, is churn', () => {
      expect(
        churn(
          [tenant('x', 'CANCELED')],
          [
            change('x', 'ACTIVE', 'SUSPENDED', '2026-10-04T12:00:00.000Z'),
            change('x', 'SUSPENDED', 'CANCELED', '2026-10-09T12:00:00.000Z'),
          ],
        ),
      ).toEqual({ canceledThisMonth: 1, churnBaseAccounts: 1, churnRate: 1 })
    })

    it('a cancelled trial is not churn, even if it became paying in the month before cancelling', () => {
      expect(
        churn(
          [tenant('a', 'ACTIVE'), tenant('trial', 'CANCELED'), tenant('converted', 'CANCELED')],
          [
            change('trial', 'TRIAL', 'CANCELED', '2026-10-04T12:00:00.000Z'),
            change('converted', 'TRIAL', 'ACTIVE', '2026-10-02T12:00:00.000Z'),
            change('converted', 'ACTIVE', 'CANCELED', '2026-10-09T12:00:00.000Z'),
          ],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 1, churnRate: 0 })
    })

    it('ignores cancellations after the reference month', () => {
      expect(
        churn(
          [tenant('x', 'CANCELED')],
          [change('x', 'ACTIVE', 'CANCELED', '2026-11-05T12:00:00.000Z')],
        ),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 1, churnRate: 0 })
    })

    it('does not depend on the order in which the history arrives', () => {
      const changes = [
        change('x', 'CANCELED', 'ACTIVE', '2026-10-08T12:00:00.000Z'),
        change('x', 'ACTIVE', 'CANCELED', '2026-09-20T12:00:00.000Z'),
        change('x', 'ACTIVE', 'CANCELED', '2026-10-18T12:00:00.000Z'),
      ]

      expect(churn([tenant('x', 'CANCELED')], changes)).toEqual(
        churn([tenant('x', 'CANCELED')], [...changes].reverse()),
      )
      expect(churn([tenant('x', 'CANCELED')], changes)).toEqual({
        canceledThisMonth: 0,
        churnBaseAccounts: 0,
        churnRate: null,
      })
    })
  })

  describe('turn of the month in the São Paulo time zone', () => {
    it('a cancellation at 23:30 on September 30 (02:30 UTC on October 1) belongs to September', () => {
      const changes = [change('x', 'ACTIVE', 'CANCELED', '2026-10-01T02:30:00.000Z')]

      expect(churn([tenant('x', 'CANCELED')], changes)).toEqual({
        canceledThisMonth: 0,
        churnBaseAccounts: 0,
        churnRate: null,
      })
      expect(churn([tenant('x', 'CANCELED')], changes, septemberReference)).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 1,
        churnRate: 1,
      })
    })

    it('a cancellation at exactly 00:00 on day 1 belongs to the new month, and the account enters its base', () => {
      const changes = [change('x', 'ACTIVE', 'CANCELED', '2026-10-01T03:00:00.000Z')]

      expect(churn([tenant('x', 'CANCELED')], changes)).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 1,
        churnRate: 1,
      })
      expect(churn([tenant('x', 'CANCELED')], changes, septemberReference)).toEqual({
        canceledThisMonth: 0,
        churnBaseAccounts: 1,
        churnRate: 0,
      })
    })

    it('at 23:30 on October 31 (already November in UTC) the reference is still October', () => {
      const lastEveningOfOctober = new Date('2026-11-01T02:30:00.000Z')
      const changes = [change('x', 'ACTIVE', 'CANCELED', '2026-11-01T02:00:00.000Z')]

      expect(churn([tenant('x', 'CANCELED')], changes, lastEveningOfOctober)).toEqual({
        canceledThisMonth: 1,
        churnBaseAccounts: 1,
        churnRate: 1,
      })
    })

    it('at the turn of the year, 23:00 on December 31 belongs to December and not January', () => {
      const changes = [change('x', 'ACTIVE', 'CANCELED', '2027-01-01T02:00:00.000Z')]

      expect(
        churn([tenant('x', 'CANCELED')], changes, new Date('2027-01-10T15:00:00.000Z')),
      ).toEqual({ canceledThisMonth: 0, churnBaseAccounts: 0, churnRate: null })
      expect(
        churn([tenant('x', 'CANCELED')], changes, new Date('2026-12-10T15:00:00.000Z')),
      ).toEqual({ canceledThisMonth: 1, churnBaseAccounts: 1, churnRate: 1 })
    })
  })
})

describe('calculateChurnRate', () => {
  it('divides the cancellations by the base and returns null without a base', () => {
    expect(calculateChurnRate(1, 40)).toBe(0.025)
    expect(calculateChurnRate(0, 0)).toBeNull()
  })
})
