import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  createMaintenanceTicketRequestSchema,
  maintenanceActionSchema,
  updateMaintenanceTicketRequestSchema,
} from '../../schemas/maintenance-ticket-input.schema'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-01T12:00:00Z') })
})

afterEach(() => {
  vi.useRealTimers()
})

it('accepts optional service dates with an explicit timezone and rejects invalid appointments', () => {
  const ticket = {
    contractId: 'contract',
    category: 'PLUMBING',
    priority: 'NORMAL',
    title: 'Leak',
    description: 'Kitchen leak',
  }
  expect(createMaintenanceTicketRequestSchema.parse(ticket).scheduledAt).toBeUndefined()
  expect(
    createMaintenanceTicketRequestSchema.parse({
      ...ticket,
      scheduledAt: '2026-10-24T14:00:00-03:00',
    }).scheduledAt,
  ).toEqual(new Date('2026-10-24T17:00:00Z'))
  for (const scheduledAt of ['invalid', '', '2026-10-24T14:00:00']) {
    expect(createMaintenanceTicketRequestSchema.safeParse({ ...ticket, scheduledAt }).success).toBe(
      false,
    )
  }
})

it('requires a timezone-aware date when scheduling through the dedicated action', () => {
  expect(
    maintenanceActionSchema.parse({ action: 'schedule', scheduledAt: '2026-10-24T14:00:00-03:00' }),
  ).toEqual({ action: 'schedule', scheduledAt: '2026-10-24T14:00:00-03:00' })
  for (const scheduledAt of [undefined, null, '', '2026-10-24T14:00'])
    expect(maintenanceActionSchema.safeParse({ action: 'schedule', scheduledAt }).success).toBe(
      false,
    )
})

it('distinguishes preserving, clearing and replacing a service appointment', () => {
  expect(updateMaintenanceTicketRequestSchema.parse({ title: 'Leak' }).scheduledAt).toBeUndefined()
  expect(updateMaintenanceTicketRequestSchema.parse({ scheduledAt: null }).scheduledAt).toBeNull()
  expect(
    updateMaintenanceTicketRequestSchema.parse({ scheduledAt: '2026-10-24T17:00:00Z' }).scheduledAt,
  ).toEqual(new Date('2026-10-24T17:00:00Z'))
})

it('rejects a service date in the past, keeping five minutes of tolerance', () => {
  const schedule = (scheduledAt: string) =>
    maintenanceActionSchema.safeParse({ action: 'schedule', scheduledAt }).success
  expect(schedule('2026-10-01T11:56:00Z')).toBe(true)
  expect(schedule('2026-10-01T11:54:00Z')).toBe(false)
  expect(schedule('2025-10-01T12:00:00Z')).toBe(false)
  expect(
    updateMaintenanceTicketRequestSchema.safeParse({ scheduledAt: '2026-09-30T12:00:00Z' }).success,
  ).toBe(false)
  const issue = maintenanceActionSchema.safeParse({
    action: 'schedule',
    scheduledAt: '2026-09-30T12:00:00Z',
  }).error?.issues[0]
  expect(issue).toMatchObject({ path: ['scheduledAt'], params: { i18nKey: 'scheduleInPast' } })
})

it('asks for at least ten characters in every reason', () => {
  for (const action of [
    { action: 'contest' },
    { action: 'requestReplacement' },
    { action: 'rejectReplacement', requestId: 'request' },
    { action: 'reopen', status: 'OPEN' },
  ]) {
    expect(maintenanceActionSchema.safeParse({ ...action, reason: 'x' }).success).toBe(false)
    expect(maintenanceActionSchema.safeParse({ ...action, reason: '  curto   ' }).success).toBe(
      false,
    )
    expect(maintenanceActionSchema.safeParse({ ...action, reason: '  123456789  ' }).success).toBe(
      false,
    )
    expect(maintenanceActionSchema.safeParse({ ...action, reason: '  1234567890  ' }).success).toBe(
      true,
    )
    expect(
      maintenanceActionSchema.safeParse({ ...action, reason: 'Serviço mal feito' }).success,
    ).toBe(true)
  }
})
