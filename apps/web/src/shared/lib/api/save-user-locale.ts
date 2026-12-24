import type { AppLocale } from '@/i18n/types/locale.types'

import { httpClient, type HttpClient } from './http-client'

export async function saveUserLocale(
  locale: AppLocale,
  client: HttpClient = httpClient,
): Promise<void> {
  try {
    await client.put<void>('/auth/me/locale', { locale })
  } catch {
    return
  }
}
