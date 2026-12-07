import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { isAppLocale } from '@/i18n/routing'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { RegistrationProfileScreen } from '@modules/auth'

export async function generateMetadata({ params }: LocaleRoutePageProps) {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()
  const t = await getTranslations({ locale, namespace: 'auth.register' })

  return { title: t('metadataTitle') }
}

export default function RegisterPage() {
  return <RegistrationProfileScreen />
}
