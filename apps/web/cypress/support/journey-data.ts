// Shared data helpers for the full journeys: valid Brazilian documents and business dates.

function checkDigit(digits: number[], weights: number[]) {
  const rest = digits.reduce((total, digit, index) => total + digit * weights[index], 0) % 11
  return rest < 2 ? 0 : 11 - rest
}
function randomDigits(length: number) {
  return Array.from({ length }, () => Math.floor(Math.random() * 10))
}

export function randomCpf() {
  const base = randomDigits(9)
  const first = checkDigit(base, [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigit([...base, first], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return [...base, first, second].join('')
}

export function randomCnpj() {
  const base = [...randomDigits(8), 0, 0, 0, 1]
  const first = checkDigit(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigit([...base, first], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return [...base, first, second].join('')
}

// Business dates (due dates, payments, schedules) follow the São Paulo calendar, not UTC.
export function saoPauloDate(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date)
}

// A weekday at least two days ahead, so agenda advance-notice rules never get in the way.
// Noon in São Paulo (15:00 UTC) keeps the UTC weekday and the São Paulo date on the same day.
export function nextBusinessDay() {
  const date = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
  date.setUTCHours(15, 0, 0, 0)
  while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1)
  return date
}
