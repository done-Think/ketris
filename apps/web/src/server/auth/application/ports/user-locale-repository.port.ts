import type { AppLocale } from '@/i18n/types/locale.types'

export interface UserLocaleRepository {
  saveLocale(userId: string, locale: AppLocale): Promise<void>
}
