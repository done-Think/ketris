import type { ReactNode } from 'react'

export interface EmptyStatePanelProps {
  icon: ReactNode
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
}
