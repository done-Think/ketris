import { describe, expect, it } from 'vitest'

import {
  CHARGE_LEAD_DAYS,
  chargeDueDate,
  isChargeExpired,
  shouldCreateCharge,
} from '../../domain/access-charge-schedule'
import type { TenantStatus } from '../../types/tenant-account'

const day = (value: string) => new Date(`${value}T00:00:00.000Z`)

describe('chargeDueDate', () => {
  it('due date is accessUntil for active tenants', () => {
    expect(
      chargeDueDate({
        status: 'ACTIVE',
        accessUntil: day('2027-04-10'),
        trialEndsAt: null,
        billingExempt: false,
      }),
    ).toEqual(day('2027-04-10'))
  })

  it('due date is the trial end day for trial tenants', () => {
    expect(
      chargeDueDate({
        status: 'TRIAL',
        accessUntil: null,
        trialEndsAt: new Date('2027-04-11T02:30:00.000Z'),
        billingExempt: false,
      }),
    ).toEqual(day('2027-04-10'))
  })

  it('no due date for exempt, suspended, canceled, blocked', () => {
    const accessUntil = day('2027-04-10')
    expect(
      chargeDueDate({ status: 'ACTIVE', accessUntil, trialEndsAt: null, billingExempt: true }),
    ).toBeNull()
    for (const status of ['SUSPENDED', 'CANCELED', 'BLOCKED'] as TenantStatus[])
      expect(
        chargeDueDate({ status, accessUntil, trialEndsAt: accessUntil, billingExempt: false }),
      ).toBeNull()
  })

  it('no due date for an active tenant that never paid or a trial without end', () => {
    expect(
      chargeDueDate({
        status: 'ACTIVE',
        accessUntil: null,
        trialEndsAt: null,
        billingExempt: false,
      }),
    ).toBeNull()
    expect(
      chargeDueDate({
        status: 'TRIAL',
        accessUntil: null,
        trialEndsAt: null,
        billingExempt: false,
      }),
    ).toBeNull()
  })
})

describe('shouldCreateCharge', () => {
  const dueDate = day('2027-04-10')

  it('creates the charge 5 days before', () => {
    expect(CHARGE_LEAD_DAYS).toBe(5)
    expect(shouldCreateCharge(dueDate, day('2027-04-05'), 'ACTIVE')).toBe(true)
    expect(shouldCreateCharge(dueDate, day('2027-04-08'), 'ACTIVE')).toBe(true)
    expect(shouldCreateCharge(dueDate, day('2027-04-10'), 'ACTIVE')).toBe(true)
  })

  it('does not create it 6 days before', () => {
    expect(shouldCreateCharge(dueDate, day('2027-04-04'), 'ACTIVE')).toBe(false)
  })

  it('does not create it after the due date', () => {
    expect(shouldCreateCharge(dueDate, day('2027-04-11'), 'ACTIVE')).toBe(false)
  })

  it('counts the days across a month change', () => {
    expect(shouldCreateCharge(day('2027-03-02'), day('2027-02-25'), 'ACTIVE')).toBe(true)
    expect(shouldCreateCharge(day('2027-03-02'), day('2027-02-24'), 'ACTIVE')).toBe(false)
  })
})

describe('shouldCreateCharge for trial tenants', () => {
  const trialEnd = day('2027-04-10')

  it('trial charge only on the trial end day', () => {
    expect(shouldCreateCharge(trialEnd, day('2027-04-10'), 'TRIAL')).toBe(true)
    expect(shouldCreateCharge(trialEnd, day('2027-04-09'), 'TRIAL')).toBe(false)
    expect(shouldCreateCharge(trialEnd, day('2027-04-05'), 'TRIAL')).toBe(false)
    expect(shouldCreateCharge(trialEnd, day('2027-04-11'), 'TRIAL')).toBe(false)
  })
})

describe('isChargeExpired', () => {
  it('charge expires the day after the due date', () => {
    const dueDate = day('2027-04-10')
    expect(isChargeExpired(dueDate, day('2027-04-10'))).toBe(false)
    expect(isChargeExpired(dueDate, day('2027-04-11'))).toBe(true)
  })
})
