import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildAgendaEventFormSchema } from '../../schemas/agenda-event-form-schema'

const t = (key: string) => key

const baseValues = {
  customProperty: '',
  durationMinutes: 60,
  kind: '' as const,
  notes: '',
  participant: 'Cliente Teste',
  phone: '(11) 99999-0000',
  propertyId: 'property-1',
  scheduledDate: '2026-09-29',
  scheduledTime: '13:00',
  title: 'Visita ao imóvel',
}

describe('buildAgendaEventFormSchema', () => {
  it.each(['09:15', '13:01', '13:29', '13:45', '24:00', '13:30:01'])(
    'rejects unsupported time %s',
    (scheduledTime) => {
      const result = buildAgendaEventFormSchema(t).safeParse({ ...baseValues, scheduledTime })
      expect(result.success).toBe(false)
      if (!result.success)
        expect(result.error.issues).toContainEqual(
          expect.objectContaining({ path: ['scheduledTime'], message: 'timeSlotInvalid' }),
        )
    },
  )

  it('preserves a legacy time when editing without rescheduling', () => {
    const result = buildAgendaEventFormSchema(t, {
      unchangedScheduleDate: baseValues.scheduledDate,
      unchangedScheduleTime: '13:15',
    }).safeParse({ ...baseValues, scheduledTime: '13:15' })
    expect(result.success).toBe(true)
  })
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-29T09:00:00-03:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('accepts a time at least 3 hours ahead within business hours', () => {
    const result = buildAgendaEventFormSchema(t).safeParse(baseValues)
    expect(result.success).toBe(true)
  })

  it('rejects a time less than 3 hours ahead', () => {
    const result = buildAgendaEventFormSchema(t).safeParse({
      ...baseValues,
      scheduledTime: '10:00',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['scheduledTime'])
      expect(result.error.issues[0]?.message).toBe('minimumAdvanceNotice')
    }
  })

  it('allows validation outside business hours so the form can request confirmation', () => {
    const result = buildAgendaEventFormSchema(t).safeParse({
      ...baseValues,
      scheduledDate: '2026-09-30',
      scheduledTime: '22:00',
    })

    expect(result.success).toBe(true)
  })

  it('does not apply the rule again when the time is the same as saved (edit without changing the date and time)', () => {
    const result = buildAgendaEventFormSchema(t, {
      unchangedScheduleDate: '2026-01-01',
      unchangedScheduleTime: '22:00',
    }).safeParse({
      ...baseValues,
      scheduledDate: '2026-01-01',
      scheduledTime: '22:00',
    })

    expect(result.success).toBe(true)
  })

  it('applies the rule again when the time changes, even in edit mode', () => {
    const result = buildAgendaEventFormSchema(t, {
      unchangedScheduleDate: '2026-01-01',
      unchangedScheduleTime: '22:00',
    }).safeParse({
      ...baseValues,
      scheduledDate: '2026-01-01',
      scheduledTime: '23:00',
    })

    expect(result.success).toBe(false)
  })

  it('routes each validation message through the translator with the right key', () => {
    const translated = buildAgendaEventFormSchema((key) => `translated:${key}`)
    const result = translated.safeParse({ ...baseValues, title: '' })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'translated:titleRequired',
    )
  })
})
