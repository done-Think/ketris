import * as Sentry from '@sentry/nextjs'
import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { Component, type ComponentType, type ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import CrmError from '@/app/[locale]/(dashboard)/crm/error'
import DashboardError from '@/app/[locale]/(dashboard)/dashboard/error'
import DashboardSectionLayout from '@/app/[locale]/(dashboard)/dashboard/layout'
import PlatformError from '@/app/[locale]/(platform)/platform/error'
import { usePathname } from '@/i18n/navigation'
import { PlatformShell } from '@modules/platform'
import { AppShell } from '@shared/components/layout/AppShell'
import { makeQueryClient } from '@shared/lib/query/query-client'
import { startSentry } from '@shared/lib/telemetry/browser-sentry'
import { theme } from '@shared/theme/theme'
import type { RouteErrorProps } from '@shared/types/route-error'

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn(), addBreadcrumb: vi.fn() }))

beforeAll(() => startSentry(() => undefined))
vi.mock('next-auth/react', () => ({ useSession: vi.fn(), signOut: vi.fn() }))
vi.mock('@modules/platform/hooks/use-platform-actor', () => ({
  usePlatformActor: () => ({ key: ['admin-1', 'ADMIN'], enabled: true, canManage: true }),
}))
vi.mock('@/i18n/navigation', async () => {
  const React = await import('react')
  return {
    ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
    usePathname: vi.fn(),
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
    Link: React.forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement>>(
      function MockLocalizedLink({ href = '', ...props }, ref) {
        return React.createElement('a', { ...props, href, ref })
      },
    ),
  }
})

// Same contract as the App Router: the boundary sits inside the segment layout, catches what its
// children throw and renders the segment's error.tsx with `error` and `retry`.
class SegmentErrorBoundary extends Component<
  { fallback: ComponentType<RouteErrorProps>; children: ReactNode },
  { error: unknown; failed: boolean }
> {
  state = { error: undefined as unknown, failed: false }

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true }
  }

  render() {
    const { fallback: Fallback, children } = this.props
    if (!this.state.failed) return children
    return (
      <Fallback
        error={this.state.error}
        retry={() => this.setState({ error: undefined, failed: false })}
      />
    )
  }
}

// The API answers with a payload the module cannot render until `moduleFailure.broken` is false.
const moduleFailure = { broken: true }

function ModulePanel() {
  const { data } = useQuery({
    queryKey: ['module-panel'],
    queryFn: async () =>
      moduleFailure.broken ? { items: 'invalid' } : { items: ['Módulo carregado'] },
  })
  if (!data) return <p>Carregando módulo</p>
  return <p>{(data.items as string[]).map((item) => item.trim()).join()}</p>
}

function renderInShell(
  shell: ComponentType<{ children: ReactNode }>,
  fallback = DashboardError,
  queryClient = makeQueryClient({ reportError: vi.fn() }),
) {
  const Shell = shell
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <Shell>
          <SegmentErrorBoundary fallback={fallback}>
            <ModulePanel />
          </SegmentErrorBoundary>
        </Shell>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('route group error boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    moduleFailure.broken = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: { id: 'user-1', name: 'Ana', email: 'ana@example.com' },
        scope: 'tenant',
        tenantId: 't1',
        role: 'OWNER',
        accountType: 'AGENCY',
      },
      status: 'authenticated',
      update: vi.fn(),
    } as unknown as ReturnType<typeof useSession>)
  })

  it('shows the dashboard fallback inside the shell and keeps the menu usable', async () => {
    vi.mocked(usePathname).mockReturnValue('/dashboard/contracts')
    renderInShell(DashboardSectionLayout)

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'Algo deu errado.' })).toBeVisible()
    expect(screen.queryByText('Módulo carregado')).not.toBeInTheDocument()

    const menu = within(screen.getByRole('navigation'))
    expect(menu.getByRole('link', { name: 'Contratos' })).toHaveAttribute(
      'href',
      '/dashboard/contracts',
    )
    expect(menu.getByRole('link', { name: 'Meus Imóveis' })).toBeVisible()
  })

  it('fetches the module data again and renders it when the user selects try again', async () => {
    vi.mocked(usePathname).mockReturnValue('/dashboard')
    // Data of a page visited before, already inactive: the retry must keep it.
    const queryClient = makeQueryClient({ reportError: vi.fn() })
    queryClient.setQueryData(['other-page'], 'cached')
    renderInShell(DashboardSectionLayout, DashboardError, queryClient)

    moduleFailure.broken = false
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('Módulo carregado')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(queryClient.getQueryData(['other-page'])).toBe('cached')
  })

  it('reports a client render error to Sentry with the boundary that caught it', async () => {
    vi.mocked(usePathname).mockReturnValue('/crm')
    renderInShell(AppShell, CrmError)
    await screen.findByRole('alert')

    expect(Sentry.captureException).toHaveBeenCalledTimes(1)
    expect(Sentry.captureException).toHaveBeenCalledWith(expect.any(TypeError), {
      tags: { 'route.error_boundary': 'crm' },
    })
  })

  it('does not report a server error twice and links it by digest', () => {
    vi.mocked(usePathname).mockReturnValue('/dashboard')
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ThemeProvider theme={theme}>
          <DashboardError
            error={Object.assign(new Error('Server Components render'), { digest: '4242' })}
            retry={vi.fn()}
          />
        </ThemeProvider>
      </QueryClientProvider>,
    )

    expect(Sentry.captureException).not.toHaveBeenCalled()
    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'route-error', data: { digest: '4242' } }),
    )
  })

  it('shows the platform fallback inside the platform shell', async () => {
    vi.mocked(usePathname).mockReturnValue('/platform')
    renderInShell(PlatformShell, PlatformError)

    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado.')
    expect(screen.getAllByRole('link', { name: 'Tenants' })[0]).toHaveAttribute(
      'href',
      '/platform/tenants',
    )
    expect(Sentry.captureException).toHaveBeenCalledWith(expect.any(Error), {
      tags: { 'route.error_boundary': 'platform' },
    })
  })
})
