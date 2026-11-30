import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { zodResolver } from '@hookform/resolvers/zod'

import { createDashboardPropertySchema } from '../schemas/create-dashboard-property-schema'
import { isPostalCodeNotFound } from '../services/postal-code-service'
import type { DashboardPropertyFormResolver } from '../types/dashboard-property'

export function useDashboardPropertySchema() {
  const t = useTranslations('properties.create')
  return useMemo(
    () => createDashboardPropertySchema((key) => t(`errors.${key}`), { isPostalCodeNotFound }),
    [t],
  )
}

export function useDashboardPropertyResolver(): DashboardPropertyFormResolver {
  const schema = useDashboardPropertySchema()
  // zodResolver 3.x already submits the parsed output, but its type still declares the input.
  return useMemo(() => zodResolver(schema) as DashboardPropertyFormResolver, [schema])
}
