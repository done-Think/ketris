'use client'

import { useMutation } from '@tanstack/react-query'

import { getApiErrorCode } from '@shared/utils/error-message'

import { authService } from '../services/auth-service'
import type { BlockedContactFormValues } from '../types/blocked-account'

export function useBlockedAccountContact(contactToken: string) {
  const mutation = useMutation({
    mutationKey: ['auth', 'blocked-contact'],
    mutationFn: (values: BlockedContactFormValues) =>
      authService.sendBlockedAccountMessage({ contactToken, ...values }),
  })

  return {
    send: mutation.mutateAsync,
    sent: mutation.isSuccess,
    isPending: mutation.isPending,
    errorCode: mutation.isError ? (getApiErrorCode(mutation.error) ?? 'UNKNOWN') : null,
  }
}
