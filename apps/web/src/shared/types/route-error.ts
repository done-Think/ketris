// Props that the App Router passes to an error.tsx boundary (Next 16).
export type RouteErrorProps = {
  error: unknown
  retry: () => void
}

// Which error.tsx caught the error. Sent to Sentry as a tag.
export type RouteErrorBoundary = 'locale' | 'dashboard' | 'crm' | 'platform' | 'dashboard-preview'

export type RouteErrorFallbackProps = RouteErrorProps & {
  boundary: RouteErrorBoundary
}
