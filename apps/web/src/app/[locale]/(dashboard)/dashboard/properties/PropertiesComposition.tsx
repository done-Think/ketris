'use client'

import { AccessPaymentDialog } from '@modules/dashboard'
import { PropertiesDashboardPage } from '@modules/properties'

export function PropertiesComposition() {
  return (
    <PropertiesDashboardPage
      renderSubscriptionActivation={(props) => <AccessPaymentDialog {...props} />}
    />
  )
}
