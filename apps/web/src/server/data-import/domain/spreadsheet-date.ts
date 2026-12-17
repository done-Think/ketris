const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/
const slashDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/

export function parseSpreadsheetDate(value: string, locale: string): Date | null {
  const parts = dateParts(value.trim(), locale)
  if (!parts) return null
  const [year, month, day] = parts.map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  const exists =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return exists ? date : null
}

function dateParts(text: string, locale: string): string[] | null {
  const iso = isoDate.exec(text)
  if (iso) return iso.slice(1)
  const slash = slashDate.exec(text)
  if (!slash) return null
  const [, first, second, year] = slash
  return dayComesFirst(locale) ? [year, second, first] : [year, first, second]
}

function dayComesFirst(locale: string): boolean {
  const order = new Intl.DateTimeFormat(locale)
    .formatToParts(new Date(Date.UTC(2000, 11, 31, 12)))
    .map((part) => part.type)
  return order.indexOf('day') < order.indexOf('month')
}
