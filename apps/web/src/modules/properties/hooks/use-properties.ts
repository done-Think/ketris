import { queryDomainKeys } from '@shared/config/query-domains'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'

import { keepPreviousInScope, useQueryScope } from '@shared/hooks/use-query-scope'

import { propertiesService } from '../services/properties-service'
import type { QueryClient } from '@tanstack/react-query'
import type { PropertyFormValues, PropertyListFilters } from '../types/property'

export const propertyQueryKeys = {
  all: queryDomainKeys.properties,
  mediaUpload: [...queryDomainKeys.properties, 'mediaUpload'] as const,
  list: (
    tenantId: string | undefined,
    userId: string | undefined,
    role: string | undefined,
    filters: PropertyListFilters,
  ) => [...propertyQueryKeys.all, 'list', tenantId, userId, role, filters] as const,
  page: (
    tenantId: string | undefined,
    userId: string | undefined,
    role: string | undefined,
    filters: PropertyListFilters,
  ) => [...propertyQueryKeys.all, 'page', tenantId, userId, role, filters] as const,
  detail: (id: string) => [...propertyQueryKeys.all, id] as const,
}

export function usePropertyPage(filters: PropertyListFilters) {
  const { scope, tenantId, userId, role } = useQueryScope()
  return useQuery({
    queryKey: propertyQueryKeys.page(tenantId, userId, role, filters),
    queryFn: () => propertiesService.listPage(filters),
    enabled: Boolean(tenantId),
    meta: { scope },
    placeholderData: keepPreviousInScope(scope),
  })
}

export function useProperty(id: string) {
  const { data: session } = useSession()
  return useQuery({
    queryKey: [
      ...propertyQueryKeys.detail(id),
      session?.tenantId,
      session?.user?.id,
      session?.role,
    ],
    queryFn: () => propertiesService.getById(id),
    enabled: Boolean(id) && Boolean(session?.tenantId),
  })
}

export function useCreateProperty() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: PropertyFormValues) => propertiesService.create(payload),
    onSuccess: () => invalidatePropertyConsumers(queryClient),
  })
}

export function useUpdateProperty(id: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Partial<PropertyFormValues>) => propertiesService.update(id, payload),
    onSuccess: () => {
      invalidatePropertyConsumers(queryClient)
    },
  })
}

export function usePublishProperty() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => propertiesService.publish(id),
    onSuccess: () => {
      invalidatePropertyConsumers(queryClient)
    },
  })
}

export function useUnpublishProperty() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => propertiesService.unpublish(id),
    onSuccess: () => {
      invalidatePropertyConsumers(queryClient)
    },
  })
}

export function useDeleteProperty() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => propertiesService.remove(id),
    onSuccess: (_data, id) => {
      invalidatePropertyConsumers(queryClient)
      queryClient.removeQueries({ queryKey: propertyQueryKeys.detail(id) })
    },
  })
}

export function useUploadPropertyMediaBatch() {
  return useMutation({
    mutationKey: propertyQueryKeys.mediaUpload,
    mutationFn: (files: File[]) =>
      Promise.allSettled(files.map((file) => propertiesService.uploadMedia(file))),
  })
}

export function usePropertyMediaUploadsPending() {
  return useIsMutating({ mutationKey: propertyQueryKeys.mediaUpload }) > 0
}

export function usePropertyOwners(enabled = true) {
  const { data: session } = useSession()
  return useQuery({
    queryKey: [
      ...propertyQueryKeys.all,
      'owners',
      session?.tenantId,
      session?.user?.id,
      session?.role,
    ],
    queryFn: () => propertiesService.listOwners(),
    enabled:
      enabled &&
      Boolean(session?.tenantId) &&
      (session?.role === 'OWNER' || session?.role === 'AGENT'),
  })
}

function invalidatePropertyConsumers(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: propertyQueryKeys.all }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.agenda }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.team }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.contracts }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.marketplaceProperties }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.crmProperties }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.crmPublishedProperty }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.dashboard }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.financial }),
    queryClient.invalidateQueries({ queryKey: queryDomainKeys.maintenance }),
  ])
}
