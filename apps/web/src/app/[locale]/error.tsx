'use client'

import { RouteErrorFallback } from '@shared/components/layout/RouteErrorFallback'
import type { RouteErrorProps } from '@shared/types/route-error'

export default function LocaleError(props: RouteErrorProps) {
  return <RouteErrorFallback {...props} boundary="locale" />
}
