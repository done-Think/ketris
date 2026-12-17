import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement, ReactNode } from 'react'
import { render as renderWithTestingLibrary } from '@testing-library/react'

export function renderPropertyForm(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })
  return renderWithTestingLibrary(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
}
