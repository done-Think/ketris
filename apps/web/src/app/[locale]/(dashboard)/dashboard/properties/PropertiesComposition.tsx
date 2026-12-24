'use client'

import { SubscriptionActivationDialog } from '@modules/dashboard'
import { PropertiesDashboardPage } from '@modules/properties'

export function PropertiesComposition() {
  return (
    <PropertiesDashboardPage
      renderSubscriptionActivation={(props) => <SubscriptionActivationDialog {...props} />}
    />
  )
}
