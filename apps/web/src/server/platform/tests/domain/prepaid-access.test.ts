import { describe, expect, it } from 'vitest'

import {
  extendPaidAccess,
  hasPaidAccess,
  platformToday,
  type AccessExtensionInput,
} from '../../domain/prepaid-access'

const day = (value: string) => new Date(`${value}T00:00:00.000Z`)

const base: AccessExtensionInput = {
  today: day('2027-03-05'),
  accessUntil: day('2027-03-10'),
  accessAnchorDay: 10,
  trialEndsAt: null,
  status: 'ACTIVE',
}

describe('extendPaidAccess', () => {
  it('early payment keeps the contract day', () => {
    expect(extendPaidAccess(base)).toEqual({ accessUntil: day('2027-04-10'), accessAnchorDay: 10 })
  })

  it('late payment uses the payment day', () => {
    expect(extendPaidAccess({ ...base, today: day('2027-03-25') })).toEqual({
      accessUntil: day('2027-04-25'),
      accessAnchorDay: 25,
    })
  })

  it('payment on the due day keeps the contract day', () => {
    expect(extendPaidAccess({ ...base, today: day('2027-03-10') })).toEqual({
      accessUntil: day('2027-04-10'),
      accessAnchorDay: 10,
    })
  })

  it('early payments stack', () => {
    const first = extendPaidAccess(base)
    const second = extendPaidAccess({ ...base, ...first })
    expect(second.accessUntil).toEqual(day('2027-05-10'))
  })

  it('short month uses the last day', () => {
    const input = {
      ...base,
      today: day('2027-01-20'),
      accessUntil: day('2027-01-31'),
      accessAnchorDay: 31,
    }
    const first = extendPaidAccess(input)
    expect(first.accessUntil).toEqual(day('2027-02-28'))
    const second = extendPaidAccess({ ...input, ...first })
    expect(second.accessUntil).toEqual(day('2027-03-31'))
  })

  it('leap year', () => {
    const result = extendPaidAccess({
      ...base,
      today: day('2028-01-20'),
      accessUntil: day('2028-01-31'),
      accessAnchorDay: 31,
    })
    expect(result.accessUntil).toEqual(day('2028-02-29'))
  })

  it('first payment without trial', () => {
    expect(
      extendPaidAccess({
        ...base,
        today: day('2027-03-15'),
        accessUntil: null,
        accessAnchorDay: null,
      }),
    ).toEqual({ accessUntil: day('2027-04-15'), accessAnchorDay: 15 })
  })

  it('payment during the trial extends from the trial end', () => {
    expect(
      extendPaidAccess({
        ...base,
        status: 'TRIAL',
        today: day('2027-03-12'),
        accessUntil: null,
        accessAnchorDay: null,
        trialEndsAt: new Date('2027-03-15T14:00:00.000Z'),
      }),
    ).toEqual({ accessUntil: day('2027-04-15'), accessAnchorDay: 15 })
  })

  it('payment after the trial ended uses the payment day', () => {
    expect(
      extendPaidAccess({
        ...base,
        status: 'TRIAL',
        today: day('2027-03-12'),
        accessUntil: null,
        accessAnchorDay: null,
        trialEndsAt: day('2027-03-01'),
      }),
    ).toEqual({ accessUntil: day('2027-04-12'), accessAnchorDay: 12 })
  })

  it('TRIAL with a later accessUntil extends from accessUntil', () => {
    expect(
      extendPaidAccess({
        ...base,
        status: 'TRIAL',
        today: day('2027-03-12'),
        accessUntil: day('2027-04-20'),
        accessAnchorDay: 20,
        trialEndsAt: new Date('2027-03-15T14:00:00.000Z'),
      }),
    ).toEqual({ accessUntil: day('2027-05-20'), accessAnchorDay: 20 })
  })

  it('TRIAL with an earlier accessUntil extends from the trial end', () => {
    expect(
      extendPaidAccess({
        ...base,
        status: 'TRIAL',
        today: day('2027-03-12'),
        accessUntil: day('2027-03-13'),
        accessAnchorDay: 13,
        trialEndsAt: new Date('2027-03-15T14:00:00.000Z'),
      }),
    ).toEqual({ accessUntil: day('2027-04-15'), accessAnchorDay: 15 })
  })

  it('trialEndsAt at 02:30Z counts as the previous Brasília day', () => {
    expect(
      extendPaidAccess({
        ...base,
        status: 'TRIAL',
        today: day('2027-03-12'),
        accessUntil: null,
        accessAnchorDay: null,
        trialEndsAt: new Date('2027-03-16T02:30:00.000Z'),
      }),
    ).toEqual({ accessUntil: day('2027-04-15'), accessAnchorDay: 15 })
  })

  it('December to January rollover', () => {
    expect(
      extendPaidAccess({
        ...base,
        today: day('2026-12-18'),
        accessUntil: day('2026-12-20'),
        accessAnchorDay: 20,
      }),
    ).toEqual({ accessUntil: day('2027-01-20'), accessAnchorDay: 20 })
  })
})

describe('hasPaidAccess', () => {
  const today = day('2027-03-10')
  const tenant = { status: 'ACTIVE' as const, accessUntil: day('2027-03-10'), billingExempt: false }

  it('uses the Brasília day', () => {
    const brasiliaToday = platformToday(new Date('2027-03-11T02:30:00Z'))
    expect(brasiliaToday).toEqual(day('2027-03-10'))
    expect(hasPaidAccess(tenant, brasiliaToday)).toBe(true)
  })

  it('exempt account always has access', () => {
    expect(
      hasPaidAccess({ ...tenant, accessUntil: day('2027-01-01'), billingExempt: true }, today),
    ).toBe(true)
  })

  it('active without a date has no access', () => {
    expect(hasPaidAccess({ ...tenant, accessUntil: null }, today)).toBe(false)
  })

  it('active with a past date has no access', () => {
    expect(hasPaidAccess({ ...tenant, accessUntil: day('2027-03-09') }, today)).toBe(false)
  })

  it('suspended has no access even with a future date', () => {
    expect(
      hasPaidAccess({ ...tenant, status: 'SUSPENDED', accessUntil: day('2027-04-01') }, today),
    ).toBe(false)
  })

  it('trial has access', () => {
    expect(hasPaidAccess({ ...tenant, status: 'TRIAL', accessUntil: null }, today)).toBe(true)
  })
})
