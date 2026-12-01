import '@tanstack/react-query'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** Opt-in: shows the global error snackbar when the mutation fails (DTK-237). */
      errorToast?: boolean
    }
  }
}
