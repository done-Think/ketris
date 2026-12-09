import { useQuery } from '@tanstack/react-query'

import type { SessionStatus } from '../types'

import { captureService } from '../services/capture-service'
import { captureKeys } from '../config/capture-query-keys'

const waitingForAgency: SessionStatus[] = ['REVIEW', 'REJECTED']

export function useCaptureSession(token: string) {
  return useQuery({
    gcTime: 0,
    queryKey: captureKeys.session(token),
    queryFn: ({ signal }) => captureService.getSession(token, signal),
    refetchInterval: (query) =>
      waitingForAgency.includes(query.state.data?.status ?? 'CREATED') ? 3000 : false,
  })
}
