'use client'

import { CssBaseline, ThemeProvider } from '@mui/material'
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import 'dayjs/locale/es'
import 'dayjs/locale/pt-br'
import { SessionRecoveryProvider } from '@shared/components/providers/SessionRecoveryProvider'
import { NextIntlClientProvider, useLocale } from 'next-intl'
import { SnackbarProvider } from 'notistack'
import { useMemo, useState } from 'react'

import { formats } from '@/i18n/formats'
import { useAppDashboardNotifications } from './dashboard-notifications'
import type { LocaleProvidersProps, ProvidersProps } from '@/i18n/types/provider.types'
import {
  HttpClientSessionBridge,
  LogoutNoticeListener,
  MutationErrorSnackbar,
} from '@shared/components/providers'
import { AuthAvailabilityBoundary } from '@shared/components/layout/AuthAvailabilityBoundary'
import { DashboardNotificationsProvider } from '@shared/components/layout/DashboardNotificationsSource'
import { makeQueryClient } from '@shared/lib/query/query-client'
import { getDatePickerLocaleText, getLocalizedTheme } from '@shared/theme/localized-theme'

export function Providers({ children, nonce, session }: ProvidersProps) {
  const [queryClient] = useState(() => makeQueryClient())
  const locale = useLocale()
  const theme = useMemo(() => getLocalizedTheme(locale), [locale])

  return (
    <AppRouterCacheProvider options={{ enableCssLayer: true, nonce }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <SessionRecoveryProvider session={session}>
          <HttpClientSessionBridge />
          <QueryClientProvider client={queryClient}>
            <SnackbarProvider
              maxSnack={3}
              autoHideDuration={2000}
              anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <LogoutNoticeListener />
              <MutationErrorSnackbar />
              <DashboardNotificationsProvider useNotifications={useAppDashboardNotifications}>
                <AuthAvailabilityBoundary>{children}</AuthAvailabilityBoundary>
              </DashboardNotificationsProvider>
            </SnackbarProvider>
            <ReactQueryDevtools initialIsOpen={false} />
          </QueryClientProvider>
        </SessionRecoveryProvider>
      </ThemeProvider>
    </AppRouterCacheProvider>
  )
}

export function LocaleProviders({ children, i18n }: LocaleProvidersProps) {
  const dayjsAdapterLocale = getDayjsAdapterLocale(i18n.locale)

  return (
    <NextIntlClientProvider
      locale={i18n.locale}
      messages={i18n.messages}
      timeZone={i18n.timeZone}
      formats={formats}
    >
      <LocalizationProvider
        dateAdapter={AdapterDayjs}
        adapterLocale={dayjsAdapterLocale}
        localeText={getDatePickerLocaleText(i18n.locale)}
      >
        {children}
      </LocalizationProvider>
    </NextIntlClientProvider>
  )
}

function getDayjsAdapterLocale(locale: string) {
  if (locale === 'pt-BR') return 'pt-br'
  if (locale === 'es-ES') return 'es'

  return 'en'
}
