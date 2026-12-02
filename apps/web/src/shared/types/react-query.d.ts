import '@tanstack/react-query'

import type { QueryScope } from '@shared/hooks/use-query-scope'

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** Owner of the cached data; read by keepPreviousInScope (DTK-236). */
      scope?: QueryScope
    }
    mutationMeta: {
      /** Opt-in: shows the global error snackbar when the mutation fails (DTK-237). */
      errorToast?: boolean
    }
  }
}
