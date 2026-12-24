'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'

import { dashboardQueryKeys } from '../config/dashboard-query-keys'
import { dashboardService } from '../services/dashboard-service'
import type { AccessPlanQueryOptions, SubscriptionPaymentMethod } from '../types/tenant-plan'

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

export function useTenantAccessPlan(
  enabled: boolean,
  { pollPendingPayment = false }: AccessPlanQueryOptions = {},
) {
  const { data: session } = useSession()
  const queryClient = useQueryClient()
  const tenantId = session?.tenantId

  const query = useQuery({
    queryKey: dashboardQueryKeys.tenantSubscription(tenantId ?? ''),
    queryFn: () => dashboardService.getTenantSubscription(),
    select: (response) => response.accessPlan,
    enabled: enabled && Boolean(tenantId),
    staleTime: 0,
    refetchInterval: (query) =>
      pollPendingPayment && query.state.data?.accessPlan.pendingPaymentId
        ? PENDING_PAYMENT_REFRESH_MS
        : false,
  })
  const accessUntil = query.data?.accessUntil ?? null

  useEffect(() => {
    if (!accessUntil || !tenantId) return
    void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.tenantAccess(tenantId) })
  }, [accessUntil, queryClient, tenantId])

  return query
}

export function useStartAccessPayment() {
  const { data: session } = useSession()
  const queryClient = useQueryClient()
  const tenantId = session?.tenantId ?? ''

  return useMutation({
    mutationFn: (paymentMethod: SubscriptionPaymentMethod) =>
      dashboardService.startTenantSubscription(paymentMethod),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: dashboardQueryKeys.tenantSubscription(tenantId),
      })
    },
  })
}
