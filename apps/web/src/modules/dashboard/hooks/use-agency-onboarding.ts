'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'

import { dashboardQueryKeys } from '../config/dashboard-query-keys'
import { dashboardService } from '../services/dashboard-service'

export function useAgencyOnboarding(enabled: boolean) {
  const { data: session } = useSession()
  const tenantId = session?.tenantId

  return useQuery({
    queryKey: dashboardQueryKeys.agencyOnboarding(tenantId ?? ''),
    queryFn: () => dashboardService.getAgencyOnboarding(),
    enabled: enabled && Boolean(tenantId),
    refetchOnMount: 'always',
  })
}

export function useDismissAgencyOnboarding() {
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const tenantId = session?.tenantId ?? ''

  return useMutation({
    mutationFn: () => dashboardService.dismissAgencyOnboarding(),
    meta: { errorToast: true },
    onSuccess: (onboarding) =>
      queryClient.setQueryData(dashboardQueryKeys.agencyOnboarding(tenantId), onboarding),
  })
}
