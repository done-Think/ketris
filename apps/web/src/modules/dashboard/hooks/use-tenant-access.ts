'use client'

import { useQuery } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'

import { dashboardQueryKeys } from '../config/dashboard-query-keys'
import { dashboardService } from '../services/dashboard-service'

export function useTenantAccess(enabled: boolean) {
  const { data: session } = useSession()
  const tenantId = session?.tenantId

  return useQuery({
    queryKey: dashboardQueryKeys.tenantAccess(tenantId ?? ''),
    queryFn: () => dashboardService.getTenantAccess(),
    select: (response) => response.access,
    enabled: enabled && Boolean(tenantId),
  })
}
