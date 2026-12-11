'use client'

import { styles } from '@shared/styles/route-error-fallback.styles'

import { useEffect, useState } from 'react'
import { Button, Stack, Typography } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'

import { wasUnmountedSince } from '@shared/lib/query/unmounted-queries'
import { withSentry } from '@shared/lib/telemetry/browser-sentry'
import type { RouteErrorFallbackProps } from '@shared/types/route-error'

function serverDigest(error: unknown) {
  if (typeof error !== 'object' || error === null || !('digest' in error)) return undefined
  return typeof error.digest === 'string' ? error.digest : undefined
}

// Body of every error.tsx below the root layout. Each error.tsx sits next to the layout that
// renders its shell, so the menu stays on screen and only the page area shows this fallback.
export function RouteErrorFallback({ error, retry, boundary }: RouteErrorFallbackProps) {
  const t = useTranslations('common.errors')
  const queryClient = useQueryClient()
  // The failed area unmounts in the same commit that shows this fallback, so its queries lose
  // their observers at or after this moment.
  const [failedAt] = useState(() => Date.now())

  useEffect(() => {
    const digest = serverDigest(error)
    // A digest means a Server Component failed. onRequestError (instrumentation.ts) already
    // reported it on the server, so keep only a breadcrumb that links the two.
    if (digest) {
      withSentry((Sentry) =>
        Sentry.addBreadcrumb({
          category: 'route-error',
          level: 'error',
          message: `Route error boundary "${boundary}" rendered a server error`,
          data: { digest },
        }),
      )
      return
    }
    withSentry((Sentry) =>
      Sentry.captureException(error, { tags: { 'route.error_boundary': boundary } }),
    )
  }, [error, boundary])

  async function handleRetry() {
    // Without this reset the failed area would render the same cached data and fail again. Only
    // its queries are reset: the shell's queries and other pages' caches stay as they are.
    await queryClient.resetQueries({
      predicate: (query) => wasUnmountedSince(queryClient, query, failedAt),
    })
    retry()
  }

  return (
    <Stack role="alert" aria-live="assertive" sx={styles.content}>
      <Typography variant="h5" component="h1">
        {t('unexpectedTitle')}
      </Typography>
      <Typography color="text.secondary">{t('unexpectedDescription')}</Typography>
      <Button variant="contained" onClick={handleRetry}>
        {t('retry')}
      </Button>
    </Stack>
  )
}
