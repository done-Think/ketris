'use client'

import { useQuery } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'

import { dashboardQueryKeys } from '../config/dashboard-query-keys'
import { dashboardService } from '../services/dashboard-service'

export function useTenantPlan(enabled: boolean) {
  const { data: session } = useSession()
  const tenantId = session?.tenantId

  return useQuery({
    queryKey: dashboardQueryKeys.tenantPlan(tenantId ?? ''),
    queryFn: () => dashboardService.getTenantPlan(),
    select: (response) => response.plan,
    enabled: enabled && Boolean(tenantId),
    staleTime: 0,
  })
}
