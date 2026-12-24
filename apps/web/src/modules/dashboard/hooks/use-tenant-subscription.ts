'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'

import { dashboardQueryKeys } from '../config/dashboard-query-keys'
import { dashboardService } from '../services/dashboard-service'
import type { ApiTenantSubscriptionResponse, SubscriptionPaymentMethod } from '../types/tenant-plan'

const PENDING_PAYMENT_REFRESH_MS = 5000

export function useTenantPlanOptions() {
  const { data: session } = useSession()
  const tenantId = session?.tenantId

  return useQuery({
    queryKey: dashboardQueryKeys.tenantPlanOptions(tenantId ?? ''),
    queryFn: () => dashboardService.getTenantPlanOptions(),
    select: (response) => response.plans,
    enabled: Boolean(tenantId),
  })
}

export function useTenantSubscription(enabled = true) {
  const { data: session } = useSession()
  const queryClient = useQueryClient()
  const tenantId = session?.tenantId

  const query = useQuery({
    queryKey: dashboardQueryKeys.tenantSubscription(tenantId ?? ''),
    queryFn: () => dashboardService.getTenantSubscription(),
    select: (response) => response.subscription,
    enabled: enabled && Boolean(tenantId),
    staleTime: 0,
    refetchInterval: (query) => {
      const subscription = query.state.data?.subscription
      return subscription?.status === 'PENDING' && !subscription.active
        ? PENDING_PAYMENT_REFRESH_MS
        : false
    },
  })
  const active = query.data?.active === true

  useEffect(() => {
    if (!active || !tenantId) return
    void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.tenantAccess(tenantId) })
  }, [active, queryClient, tenantId])

  return query
}

export function useStartTenantSubscription() {
  const { data: session } = useSession()
  const queryClient = useQueryClient()
  const tenantId = session?.tenantId ?? ''

  return useMutation({
    mutationFn: (paymentMethod: SubscriptionPaymentMethod) =>
      dashboardService.startTenantSubscription(paymentMethod),
    onSuccess: ({ subscription }) => {
      queryClient.setQueryData<ApiTenantSubscriptionResponse>(
        dashboardQueryKeys.tenantSubscription(tenantId),
        { subscription },
      )
    },
  })
}
