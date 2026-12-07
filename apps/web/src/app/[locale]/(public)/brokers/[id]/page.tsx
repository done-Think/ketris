import { cache } from 'react'
import { notFound } from 'next/navigation'
import { redirect } from '@/i18n/navigation'
import { getTranslations } from 'next-intl/server'

import { privateMetadata, publicMetadata } from '@/i18n/seo'

import { isAppLocale } from '@/i18n/routing'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import type { AppLocale } from '@/i18n/types/locale.types'
import { marketplaceContainer } from '@server/marketplace/container'
import { BrokerProfileNotFoundError } from '@server/marketplace/domain/errors'
import { BrokerPublicProfilePage } from '@modules/marketplace'
import { toBrokerProfile } from '@modules/marketplace/utils/broker-profile-adapter'

const getBroker = cache(async (id: string, locale: AppLocale) => {
  try {
    const profile = await marketplaceContainer.getBrokerProfileUseCase.execute({ id })
    const tFeatures = await getTranslations({ locale, namespace: 'marketplace.propertyFeatures' })

    return toBrokerProfile(
      {
        ...profile,
        publishedAt: profile.publishedAt?.toISOString() ?? null,
      },
      locale,
      tFeatures,
    )
  } catch (error) {
    if (error instanceof BrokerProfileNotFoundError) return null

    throw error
  }
})

const getAddress = cache((id: string) =>
  marketplaceContainer.profileAddressUseCase.findForProfile({ kind: 'broker', profileId: id }),
)

export async function generateMetadata({ params }: LocaleRoutePageProps<{ id: string }>) {
  const { id, locale } = await params
  if (!isAppLocale(locale)) notFound()
  const t = await getTranslations({ locale, namespace: 'marketplace.metadata' })
  const broker = await getBroker(id, locale)

  if (!broker) {
    return {
      ...privateMetadata,
      title: t('brokerNotFound.metadataTitle'),
    }
  }

  const address = await getAddress(broker.id)
  return {
    ...publicMetadata(
      locale,
      address
        ? { pathname: '/p/[handle]', params: { handle: address.handle } }
        : { pathname: '/brokers/[id]', params: { id } },
    ),
    title: `Ketris | ${broker.name}`,
    description: t('details.brokerDescription', {
      name: broker.name,
      creci: broker.creci ?? '',
      region: broker.region ?? '',
    }),
  }
}

export default async function BrokerPage({ params }: LocaleRoutePageProps<{ id: string }>) {
  const { id, locale } = await params
  if (!isAppLocale(locale)) notFound()
  const broker = await getBroker(id, locale)

  if (!broker) notFound()
  const address = await getAddress(broker.id)
  if (address)
    redirect({ locale, href: { pathname: '/p/[handle]', params: { handle: address.handle } } })

  return <BrokerPublicProfilePage broker={broker} />
}
