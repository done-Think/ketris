import { useTenantSessionScope } from '@shared/hooks/use-tenant-session-scope'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { contractsQueryKeys } from '../config/query-keys'
import { inspectionsService } from '../services/inspections-service'
import type {
  AcknowledgeInspectionPayload,
  CreateInspectionPayload,
  InspectionItemPayload,
} from '../types/inspection'
import { downscaleImage } from '../utils/downscale-image'
import { useInvalidateContracts } from './use-invalidate-contracts'

export function useContractInspections(contractId: string, enabled: boolean) {
  const scope = useTenantSessionScope()
  const session = scope.session
  return useQuery({
    queryKey: [
      ...contractsQueryKeys.actor(scope.tenantId, session?.user?.id, session?.role),
      'inspections',
      contractId,
    ],
    queryFn: () => inspectionsService.list(contractId),
    enabled: enabled && scope.enabled && Boolean(contractId),
  })
}

function useRefreshInspections(contractId: string) {
  const scope = useTenantSessionScope()
  const client = useQueryClient()
  return () =>
    client.invalidateQueries({
      queryKey: [
        ...contractsQueryKeys.actor(scope.tenantId, scope.session?.user?.id, scope.session?.role),
        'inspections',
        contractId,
      ],
    })
}

export function useCreateInspection(contractId: string) {
  const refresh = useRefreshInspections(contractId)
  return useMutation({
    mutationFn: (payload: CreateInspectionPayload) =>
      inspectionsService.create(contractId, payload),
    onSuccess: refresh,
  })
}

export function useInspectionItemActions(contractId: string, inspectionId: string) {
  const refresh = useRefreshInspections(contractId)
  const add = useMutation({
    mutationFn: (payload: InspectionItemPayload) =>
      inspectionsService.addItem(inspectionId, payload),
    onSuccess: refresh,
  })
  const update = useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: InspectionItemPayload }) =>
      inspectionsService.updateItem(inspectionId, itemId, payload),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: (itemId: string) => inspectionsService.removeItem(inspectionId, itemId),
    onSuccess: refresh,
  })
  const addPhoto = useMutation({
    mutationFn: async ({ itemId, file }: { itemId: string; file: File }) =>
      inspectionsService.addPhoto(inspectionId, itemId, await downscaleImage(file)),
    onSuccess: refresh,
  })
  const removePhoto = useMutation({
    mutationFn: ({ itemId, photoId }: { itemId: string; photoId: string }) =>
      inspectionsService.removePhoto(inspectionId, itemId, photoId),
    onSuccess: refresh,
  })
  return { add, update, remove, addPhoto, removePhoto }
}

export function useCompleteInspection(contractId: string, inspectionId: string) {
  const refresh = useRefreshInspections(contractId)
  const invalidateContracts = useInvalidateContracts()
  return useMutation({
    mutationFn: () => inspectionsService.complete(inspectionId),
    // The report becomes a contract document, so the contract detail has to reload as well.
    onSuccess: () => Promise.all([refresh(), invalidateContracts()]),
  })
}

export function useAcknowledgeInspection(contractId: string, inspectionId: string) {
  const refresh = useRefreshInspections(contractId)
  return useMutation({
    mutationFn: (payload: AcknowledgeInspectionPayload) =>
      inspectionsService.acknowledge(inspectionId, payload),
    onSuccess: refresh,
  })
}
