'use client'

import { queryDomainKeys } from '@shared/config/query-domains'
import { useQueryScope } from '@shared/hooks/use-query-scope'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { instagramQueryKeys } from '../config/instagram-query-keys'
import { instagramService } from '../services/instagram-service'
import type { InstagramPublicationRequest, InstagramRetryRequest } from '../types/instagram'
import { canConnectInstagram } from '../utils/instagram-access'
import { instagramPublicationsPollingInterval } from '../utils/instagram-polling'

export function useInstagramConnection() {
  const { scope, tenantId, userId, role, enabled } = useQueryScope()
  return useQuery({
    queryKey: instagramQueryKeys.connection(tenantId, userId, role),
    queryFn: () => instagramService.connection(),
    enabled: enabled && canConnectInstagram(role),
    meta: { scope },
  })
}

export function useInstagramPublications(propertyId: string, active: boolean) {
  const { scope, tenantId, userId, role, enabled } = useQueryScope()
  return useQuery({
    queryKey: instagramQueryKeys.publications(tenantId, userId, role, propertyId),
    queryFn: () => instagramService.publications(propertyId),
    refetchOnMount: 'always',
    enabled: active && enabled && canConnectInstagram(role),
    meta: { scope },
    refetchInterval: (query) =>
      instagramPublicationsPollingInterval(query.state.data, query.state.error),
  })
}

export function useConnectInstagram() {
  return useMutation({
    mutationFn: () => instagramService.connect(),
    onSuccess: ({ authorizationUrl }) => window.location.assign(authorizationUrl),
  })
}

export function useDisconnectInstagram() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => instagramService.disconnect(),
    onSuccess: () => invalidateInstagram(client),
  })
}

export function useQueueInstagramPublication() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ propertyId, input }: InstagramPublicationRequest) =>
      instagramService.queue(propertyId, input),
    onSuccess: () => client.invalidateQueries({ queryKey: queryDomainKeys.instagramPublications }),
  })
}

export function useRetryInstagramPublication() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, requestId }: InstagramRetryRequest) => instagramService.retry(id, requestId),
    onSuccess: () => client.invalidateQueries({ queryKey: queryDomainKeys.instagramPublications }),
  })
}

export function invalidateInstagram(client: QueryClient) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryDomainKeys.instagramConnection }),
    client.invalidateQueries({ queryKey: queryDomainKeys.instagramPublications }),
  ])
}
