'use client'

import { RouteErrorFallback } from '@shared/components/layout/RouteErrorFallback'
import type { RouteErrorProps } from '@shared/types/route-error'

export default function DashboardError(props: RouteErrorProps) {
  return <RouteErrorFallback {...props} boundary="dashboard" />
}
