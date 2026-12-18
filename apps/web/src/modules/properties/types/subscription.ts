import type { ReactNode } from 'react'

export type SubscriptionActivationSlotProps = {
  open: boolean
  onClose: () => void
}
export type RenderSubscriptionActivation = (props: SubscriptionActivationSlotProps) => ReactNode
