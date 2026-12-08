import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { publicMetadata } from '@/i18n/seo'

import { isAppLocale } from '@/i18n/routing'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { SearchResultsPage } from '@modules/marketplace'
import { isMarketplacePropertyType } from '@modules/marketplace/config/property-types'
import type { SearchResultPurpose } from '@modules/marketplace/types/search'
import { parsePriceRange } from '@modules/marketplace/utils/search'
import type { SearchResultsRoutePageProps } from '@modules/marketplace/types/search'

function getSelectedPurpose(searchParams: SearchResultsRoutePageProps['searchParams']) {
  const purpose = searchParams?.purpose

  if (purpose === 'buy' || purpose === 'comprar') return 'comprar'

  return 'alugar'
}

function getSelectedLocation(searchParams: SearchResultsRoutePageProps['searchParams']) {
  return searchParams?.city ?? searchParams?.location
}

export async function generateMetadata({
  params,
  searchParams,
}: LocaleRoutePageProps<
  Record<never, never>,
  NonNullable<SearchResultsRoutePageProps['searchParams']>
>) {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()
  const resolvedSearchParams = await searchParams
  const t = await getTranslations({ locale, namespace: 'marketplace.metadata' })
  const metadataKey =
    getSelectedPurpose(resolvedSearchParams) === 'comprar' ? 'searchBuy' : 'searchRent'

  return {
    ...publicMetadata(locale, '/properties'),
    title: t(`${metadataKey}.metadataTitle`),
    description: t(`${metadataKey}.metadataDescription`),
  }
}

export default async function PropertiesPage({
  searchParams,
}: LocaleRoutePageProps<
  Record<never, never>,
  NonNullable<SearchResultsRoutePageProps['searchParams']>
>) {
  const resolvedSearchParams = await searchParams
  const selectedPurpose: SearchResultPurpose = getSelectedPurpose(resolvedSearchParams)
  const selectedLocation = getSelectedLocation(resolvedSearchParams)

  const propertyType = resolvedSearchParams?.propertyType

  return (
    <SearchResultsPage
      key={JSON.stringify([
        selectedPurpose,
        resolvedSearchParams?.city,
        selectedLocation,
        propertyType,
        resolvedSearchParams?.priceRange,
      ])}
      purpose={selectedPurpose}
      initialLocation={selectedLocation}
      initialCity={resolvedSearchParams?.city}
      initialPropertyType={isMarketplacePropertyType(propertyType) ? propertyType : null}
      initialPriceRange={parsePriceRange(resolvedSearchParams?.priceRange)}
    />
  )
}
