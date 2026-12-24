'use client'

import type { SubscriptionPaymentPanelProps } from '../types/tenant-plan'
import { SubscriptionCardPanel } from './SubscriptionCardPanel'
import { SubscriptionPixPanel } from './SubscriptionPixPanel'

export function SubscriptionPaymentPanel({
  paymentMethod,
  started,
}: SubscriptionPaymentPanelProps) {
  return paymentMethod === 'CREDIT_CARD' ? (
    <SubscriptionCardPanel checkout={started.cardCheckout} />
  ) : (
    <SubscriptionPixPanel pix={started.pix} />
  )
}
