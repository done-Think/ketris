import type { AppLocale } from './types/locale.types'
import type { AppMessages } from './types/messages.types'

declare module 'next-intl' {
  interface AppConfig {
    Locale: AppLocale
    Messages: AppMessages
  }
}
