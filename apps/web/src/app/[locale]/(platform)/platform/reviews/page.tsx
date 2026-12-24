import { createLocalizedMetadata } from '@/i18n/metadata'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { PlatformReviewModerationPage } from '@modules/platform'

export const generateMetadata = async ({ params }: LocaleRoutePageProps) => {
  const { locale } = await params
  return createLocalizedMetadata('platform.metadata.reviews', locale)
}

export default async function PlatformReviewsRoute({ params }: LocaleRoutePageProps) {
  await params
  return <PlatformReviewModerationPage />
}
