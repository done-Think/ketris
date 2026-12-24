'use client'

import { SubscriptionActivationDialog } from '@modules/dashboard'
import { InstagramPublicationReview, useQueueInstagramPublication } from '@modules/instagram'
import { CreatePropertyDashboardPage } from '@modules/properties'

export function CreatePropertyComposition() {
  const queueInstagramPublication = useQueueInstagramPublication()
  return (
    <CreatePropertyDashboardPage
      queueInstagramPublication={queueInstagramPublication.mutateAsync}
      renderInstagramReview={(props) => <InstagramPublicationReview {...props} />}
      renderSubscriptionActivation={(props) => <SubscriptionActivationDialog {...props} />}
    />
  )
}
