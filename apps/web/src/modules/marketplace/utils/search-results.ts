import { formatCurrency } from '@shared/lib/utils/format'
import { defaultLocale } from '@/i18n/routing'
import type { AppLocale } from '@/i18n/types/locale.types'

export function formatCompactCurrency(value: number, locale: AppLocale = defaultLocale) {
  return formatCurrency(value, locale, { maximumFractionDigits: 0 })
}
