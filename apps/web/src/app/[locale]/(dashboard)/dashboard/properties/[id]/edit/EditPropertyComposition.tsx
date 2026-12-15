'use client'

import { InstagramPublicationReview, useQueueInstagramPublication } from '@modules/instagram'
import { EditPropertyDashboardPage } from '@modules/properties'
import type { EditPropertyDashboardPageProps } from '@modules/properties'

export function EditPropertyComposition({
  propertyId,
}: Pick<EditPropertyDashboardPageProps, 'propertyId'>) {
  const queueInstagramPublication = useQueueInstagramPublication()
  return (
    <EditPropertyDashboardPage
      propertyId={propertyId}
      queueInstagramPublication={queueInstagramPublication.mutateAsync}
      renderInstagramReview={(props) => <InstagramPublicationReview {...props} />}
    />
  )
}
