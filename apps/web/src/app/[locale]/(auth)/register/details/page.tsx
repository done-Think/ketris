import { redirect, notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { getPathname } from '@/i18n/navigation'
import { isAppLocale, resolveLocale } from '@/i18n/routing'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { authRoutes, isRegistrationProfileId, RegistrationDetailsScreen } from '@modules/auth'

export async function generateMetadata({
  params,
}: LocaleRoutePageProps<Record<never, never>, { profile?: string | string[] }>) {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()
  const t = await getTranslations({ locale, namespace: 'auth.registerDetails' })

  return { title: t('metadataTitle') }
}

export default async function RegisterDetailsPage({
  params,
  searchParams,
}: LocaleRoutePageProps<Record<never, never>, { profile?: string | string[] }>) {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()
  const resolvedSearchParams = await searchParams
  const requestedProfile = Array.isArray(resolvedSearchParams?.profile)
    ? resolvedSearchParams.profile[0]
    : resolvedSearchParams?.profile

  if (!isRegistrationProfileId(requestedProfile)) {
    redirect(getPathname({ href: authRoutes.register, locale: resolveLocale(locale) }))
  }

  return <RegistrationDetailsScreen profile={requestedProfile} />
}
