'use client'

import { SubscriptionActivationDialog } from '@modules/dashboard'
import { InstagramPropertyPanel } from '@modules/instagram'
import { PropertyDetailDashboardPage } from '@modules/properties'
import type { PropertyDetailDashboardPageProps } from '@modules/properties'

export function PropertyDetailComposition({
  propertyId,
}: Pick<PropertyDetailDashboardPageProps, 'propertyId'>) {
  return (
    <PropertyDetailDashboardPage
      propertyId={propertyId}
      renderInstagramPanel={(props) => <InstagramPropertyPanel {...props} />}
      renderSubscriptionActivation={(props) => <SubscriptionActivationDialog {...props} />}
    />
  )
}
