import { useMutation, useQueryClient } from '@tanstack/react-query'

import { consentTermsVersion } from '../utils/consent-terms'
import type { AlternativeRequestInput, CaptureMode, CaptureSessionView } from '../types'

import { captureService } from '../services/capture-service'
import { useCaptureRequestSignal } from '../stores/CaptureFlowProvider'
import { captureKeys } from '../config/capture-query-keys'

function useSetCaptureSession(token: string) {
  const queryClient = useQueryClient()

  return (session: CaptureSessionView) =>
    queryClient.setQueryData(captureKeys.session(token), session)
}

export function useConsent(token: string, captureMode: CaptureMode) {
  const setSession = useSetCaptureSession(token)
  const queryClient = useQueryClient()

  const getSignal = useCaptureRequestSignal()
  return useMutation({
    gcTime: 0,
    mutationFn: () =>
      captureService.consent(
        token,
        {
          accepted: true,
          termsVersion: consentTermsVersion[captureMode],
        },
        getSignal(),
      ),
    onSuccess: (session) => {
      setSession(session)
      queryClient.removeQueries({ queryKey: captureKeys.challenges(token) })
      queryClient.removeQueries({ queryKey: captureKeys.status(token) })
    },
  })
}

export function useRequestAlternative(token: string) {
  const setSession = useSetCaptureSession(token)

  const getSignal = useCaptureRequestSignal()
  return useMutation({
    gcTime: 0,
    mutationFn: (input: AlternativeRequestInput) =>
      captureService.requestAlternative(token, input, getSignal()),
    onSuccess: setSession,
  })
}
