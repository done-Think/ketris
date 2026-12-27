import type { Metadata } from 'next'

import { createLocalizedMetadata } from '@/i18n/metadata'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { VisitReviewPage } from '@modules/marketplace'
import { parseInitialScore } from '@modules/marketplace/utils/visit-review'

export const generateMetadata = async ({ params }: LocaleRoutePageProps): Promise<Metadata> => {
  const { locale } = await params

  return {
    ...(await createLocalizedMetadata('marketplace.metadata.visitReview', locale)),
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
  }
}

export default async function VisitReviewRoutePage({
  params,
  searchParams,
}: LocaleRoutePageProps<{ token: string }, { score?: string | string[] }>) {
  const { token } = await params
  const { score } = (await searchParams) ?? {}

  return (
    <VisitReviewPage
      token={token}
      initialScore={parseInitialScore(typeof score === 'string' ? score : null)}
    />
  )
}
