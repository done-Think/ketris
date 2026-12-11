import type * as SentryModule from '@sentry/nextjs'

export type SentrySdk = typeof SentryModule

export type SentryTask = (sentry: SentrySdk) => void
