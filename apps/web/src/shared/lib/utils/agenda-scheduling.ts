export const AGENDA_MINIMUM_ADVANCE_HOURS = 3
export const AGENDA_MINIMUM_VISIT_MINUTES = 30
export const AGENDA_BUSINESS_HOURS_START = 8
export const AGENDA_BUSINESS_HOURS_END = 18
export const AGENDA_TIMEZONE = 'America/Sao_Paulo'
export const AGENDA_TIME_SLOT_MINUTES = 30

export function isAgendaHalfHourStart(date: Date): boolean {
  return (
    Number.isFinite(date.getTime()) && date.getTime() % (AGENDA_TIME_SLOT_MINUTES * 60000) === 0
  )
}

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: AGENDA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function agendaParts(date: Date) {
  return Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]))
}

function localParts(date: Date) {
  const parts = agendaParts(date)
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    seconds: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  }
}

export function isAgendaPeriodWithinBusinessHours(start: Date, end: Date): boolean {
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start)
    return false
  const first = localParts(start)
  const last = localParts(end)
  return (
    first.day === last.day &&
    first.seconds >= AGENDA_BUSINESS_HOURS_START * 3600 &&
    last.seconds <= AGENDA_BUSINESS_HOURS_END * 3600
  )
}

export function agendaWallClock(date: Date) {
  const parts = agendaParts(date)
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  }
}

function agendaOffset(instant: number): number {
  const parts = agendaParts(new Date(instant))
  const wallClock = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  )
  return wallClock - Math.floor(instant / 1000) * 1000
}

export function agendaWallClockToDate(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const wallClock = Date.UTC(year, month - 1, day, hour, minute)
  if (!Number.isFinite(wallClock)) return new Date(Number.NaN)
  const firstGuess = wallClock - agendaOffset(wallClock)
  return new Date(wallClock - agendaOffset(firstGuess))
}
