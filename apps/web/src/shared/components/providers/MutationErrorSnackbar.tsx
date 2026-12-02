'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useEffect } from 'react'

import { useApiErrorMessage } from '@shared/hooks/use-api-error-message'

/**
 * Global error feedback for mutations that opt in with `meta: { errorToast: true }`. Opt-in because
 * most mutations show their error at the call site, which the MutationCache cannot see.
 */
export function MutationErrorSnackbar() {
  const queryClient = useQueryClient()
  const { enqueueSnackbar } = useSnackbar()
  const errorMessage = useApiErrorMessage()
  const t = useTranslations('common.apiErrors')

  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type !== 'updated' || event.action.type !== 'error') return
        if (event.mutation.meta?.errorToast !== true) return
        enqueueSnackbar(errorMessage(event.action.error, t('unexpected')), { variant: 'error' })
      }),
    [enqueueSnackbar, errorMessage, queryClient, t],
  )

  return null
}
