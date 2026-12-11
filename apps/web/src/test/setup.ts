import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import { defaultTimeZone, formats } from '@/i18n/formats'
import { defaultLocale } from '@/i18n/routing'

async function loadRealMessages() {
  const locale = defaultLocale
  const namespaces = [
    'common',
    'contracts',
    'agenda',
    'auth',
    'crm',
    'dashboard',
    'face_check',
    'charges',
    'marketplace',
    'platform',
    'properties',
    'imports',
    'validation',
  ] as const

  const loaded = await Promise.all(
    namespaces.map((namespace) => import(`@/i18n/messages/${locale}/${namespace}.json`)),
  )

  return {
    locale,
    timeZone: defaultTimeZone,
    messages: Object.fromEntries(
      namespaces.map((namespace, index) => [namespace, loaded[index].default]),
    ),
  }
}

vi.mock('next-intl', async () => {
  const actual = await vi.importActual<typeof import('next-intl')>('next-intl')
  const { messages, locale, timeZone } = await loadRealMessages()
  // Like the real hooks, return the same instance on every render so memoized values stay stable.
  const translators = new Map<string, ReturnType<typeof actual.createTranslator>>()
  const formatter = actual.createFormatter({ locale, timeZone, formats })

  return {
    ...actual,
    useLocale: () => locale,
    useTranslations: (namespace?: string) => {
      const key = namespace ?? ''
      let translator = translators.get(key)
      if (!translator) {
        translator = actual.createTranslator({ locale, messages, namespace, formats })
        translators.set(key, translator)
      }
      return translator
    },
    useFormatter: () => formatter,
  }
})

vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  useParams: () => ({}),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  }),
}))

vi.mock('@/i18n/navigation', async () => {
  const { getPathname } =
    await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')
  const React = await import('react')

  function formatHref(
    href:
      | string
      | { pathname: string; params?: Record<string, string>; query?: Record<string, string> },
  ) {
    if (typeof href === 'string') return href

    const pathname = href.params
      ? Object.entries(href.params).reduce(
          (currentPathname, [key, value]) => currentPathname.replace(`[${key}]`, value),
          href.pathname,
        )
      : href.pathname
    const localizedPathname = pathname
      .replace(/^\/properties(?=\/|$)/, '/imoveis')
      .replace(/^\/brokers(?=\/|$)/, '/corretores')
      .replace(/^\/agencies(?=\/|$)/, '/imobiliarias')
    const query = href.query ? new URLSearchParams(href.query).toString() : ''

    return query ? `${localizedPathname}?${query}` : localizedPathname
  }

  return {
    getPathname,
    usePathname: () => '/',
    useRouter: () => ({
      back: vi.fn(),
      forward: vi.fn(),
      prefetch: vi.fn(),
      push: vi.fn(),
      refresh: vi.fn(),
      replace: vi.fn(),
    }),
    Link: React.forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement>>(
      function MockLocalizedLink({ href = '', ...props }, ref) {
        return React.createElement('a', { ...props, href: formatHref(href), ref })
      },
    ),
  }
})

afterEach(() => {
  cleanup()
})
