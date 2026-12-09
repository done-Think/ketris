import { defaultLocale, routing } from '@/i18n/routing'

// `href` is a locale-free dashboard path such as `/dashboard/leads?leadId=abc`.
export function notificationEmailLink(href: string | null): string {
  const origin = new URL(process.env.NEXTAUTH_URL ?? '')
  if (origin.protocol !== 'http:' && origin.protocol !== 'https:') {
    throw new Error('NEXTAUTH_URL precisa definir uma origem HTTP ou HTTPS válida.')
  }
  const prefixes = routing.localePrefix as { prefixes?: Record<string, string> }
  const prefix = prefixes.prefixes?.[defaultLocale] ?? ''
  return new URL(`${prefix}${href ?? '/dashboard'}`, origin).toString()
}
