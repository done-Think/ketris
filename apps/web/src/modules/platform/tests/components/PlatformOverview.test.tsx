import { ThemeProvider } from '@mui/material'
import { act, render, screen, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { useSidebarPreferencesStore } from '@shared/stores/sidebar-preferences-store'
import { theme } from '@shared/theme/theme'
import { usePathname } from '@/i18n/navigation'

import { PlatformOverview } from '../../components/PlatformOverview'
import { PlatformShell } from '../../components/PlatformShell'

const { useTenantsPage, usePlatformOverview, usePlatformActor, useReviewModerationSummary } =
  vi.hoisted(() => ({
    useTenantsPage: vi.fn(),
    usePlatformOverview: vi.fn(),
    usePlatformActor: vi.fn(),
    useReviewModerationSummary: vi.fn(),
  }))

type MockLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href?: string | { pathname: string; params?: Record<string, string> }
}

vi.mock('@mui/x-charts/LineChart', () => ({
  LineChart: () => <div aria-label="Growth trends chart" />,
}))

vi.mock('../../hooks/use-tenants', () => ({ useTenantsPage }))
vi.mock('../../hooks/use-platform-actor', () => ({ usePlatformActor }))
vi.mock('../../hooks/use-review-moderation', () => ({ useReviewModerationSummary }))

beforeEach(() => {
  usePlatformActor.mockReturnValue({
    key: ['admin-1', 'ADMIN'],
    enabled: true,
    canManage: true,
    canModerateReviews: true,
  })
  useReviewModerationSummary.mockReturnValue({ data: { pending: 0 } })
})

vi.mock('../../hooks/use-platform-overview', () => ({ usePlatformOverview }))

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { tenantId: 'tenant-1' }, status: 'authenticated' }),
}))

vi.mock('@/i18n/navigation', async () => {
  const React = await import('react')

  return {
    ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
    usePathname: vi.fn(() => '/platform'),
    useRouter: vi.fn(() => ({ push: vi.fn() })),
    Link: React.forwardRef<HTMLAnchorElement, MockLinkProps>(function MockLocalizedLink(
      { href = '', ...props },
      ref,
    ) {
      const localizedHref =
        typeof href === 'string'
          ? href
          : href.params
            ? Object.entries(href.params).reduce(
                (pathname, [key, value]) => pathname.replace(`[${key}]`, value),
                href.pathname,
              )
            : href.pathname

      return React.createElement('a', { ...props, href: localizedHref, ref })
    }),
  }
})

function renderOverview() {
  return render(
    <ThemeProvider theme={theme}>
      <PlatformOverview />
    </ThemeProvider>,
  )
}

describe('PlatformOverview', () => {
  // The panel is lazy (next/dynamic). Load its chunk once so the first test does not wait on it.
  beforeAll(
    () =>
      Promise.all([
        import('../../components/PlatformGrowthChart'),
        import('../../components/RecentTenantsTable'),
      ]),
    30_000,
  )

  const existingTenant = {
    id: 'existing',
    name: 'Existing agency',
    slug: 'agency',
    accountType: 'AGENCY',
    status: 'ACTIVE',
    canceledAt: null,
    createdAt: '2024-01-01T00:00:00Z',
  }

  const overviewData = {
    metrics: {
      tenantsCount: 45,
      brokersCount: 680,
      propertiesCount: 12400,
      mrr: 12450,
      churnRate: 0.025,
    },
    growthTrend: [{ year: 2026, month: 10, tenants: 45, contracts: 52 }],
    recentTenants: [
      {
        id: 'apex',
        name: 'Apex Brokers S/A',
        brokersCount: 45,
        propertiesCount: 900,
        createdAt: '2026-03-01T00:00:00.000Z',
      },
      {
        id: 'nobre',
        name: 'Nobre Imobiliária',
        brokersCount: 24,
        propertiesCount: 310,
        createdAt: '2026-02-24T00:00:00.000Z',
      },
    ],
  }

  beforeEach(() => {
    vi.mocked(useTenantsPage).mockReturnValue({
      data: {
        tenants: [existingTenant],
        totalCount: 1,
        page: 1,
        pageSize: 20,
        statusCounts: { TRIAL: 0, ACTIVE: 1, SUSPENDED: 0, BLOCKED: 0, CANCELED: 0 },
      },
      isPending: false,
      isError: false,
    })
    vi.mocked(usePlatformOverview).mockReturnValue({
      data: overviewData,
      isLoading: false,
      isError: false,
    })
  })

  it('renders the real metrics, growth chart and recent tenants', async () => {
    renderOverview()

    expect(screen.getByRole('heading', { name: 'Visão geral da plataforma' })).toBeVisible()
    expect(screen.getAllByText('45')[0]).toBeVisible()
    expect(await screen.findByLabelText('Growth trends chart')).toBeVisible()
    expect(await screen.findByText('Apex Brokers S/A')).toBeVisible()
    expect(screen.getByText('Nobre Imobiliária')).toBeVisible()
  })

  it('shows the MRR and the monthly churn calculated from the plans', () => {
    renderOverview()

    expect(screen.getByText('MRR')).toBeVisible()
    expect(screen.getByText(/R\$\s*12,5\s*mil/)).toBeVisible()
    expect(screen.getByText('Churn (mês)')).toBeVisible()
    expect(screen.getByText('2,5%')).toBeVisible()
  })

  it('shows a zero MRR without decimals', () => {
    vi.mocked(usePlatformOverview).mockReturnValue({
      data: { ...overviewData, metrics: { ...overviewData.metrics, mrr: 0 } },
      isLoading: false,
      isError: false,
    })
    renderOverview()

    expect(screen.getByText(/^R\$\s*0$/)).toBeVisible()
  })

  it('shows a dash when churn cannot be measured yet', () => {
    vi.mocked(usePlatformOverview).mockReturnValue({
      data: { ...overviewData, metrics: { ...overviewData.metrics, churnRate: null } },
      isLoading: false,
      isError: false,
    })
    renderOverview()

    const churnCard = screen.getByText('Churn (mês)').parentElement as HTMLElement
    expect(within(churnCard).getByText('—')).toBeVisible()
  })

  it('does not show sample system alerts', () => {
    renderOverview()

    expect(screen.queryByText('Alertas do sistema')).not.toBeInTheDocument()
    expect(screen.queryByText('Backup automatizado falhou')).not.toBeInTheDocument()
  })

  it('shows the current UTC time and keeps it updated', () => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'],
    })
    try {
      vi.setSystemTime(new Date('2026-10-14T13:05:10Z'))
      const view = renderOverview()

      act(() => vi.advanceTimersByTime(0))
      expect(screen.getByText('UTC ao vivo: 14/10/2026, 13:05')).toBeVisible()

      act(() => vi.advanceTimersByTime(60_000))
      expect(screen.getByText('UTC ao vivo: 14/10/2026, 13:06')).toBeVisible()

      view.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('renders both recent tenants in the accessible grid', async () => {
    renderOverview()

    const grid = await screen.findByRole('grid')
    expect(grid).toBeVisible()
    expect(within(grid).getAllByRole('row')).toHaveLength(3)
  })

  it('restores the real-tenant administrative flow from the overview inside the shell', () => {
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>
          <PlatformOverview />
        </PlatformShell>
      </ThemeProvider>,
    )

    expect(screen.getByText('Imobiliárias cadastradas')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Existing agency' })).toHaveAttribute(
      'href',
      '/platform/tenants/existing',
    )
  })

  it('renders the shared mobile header actions', () => {
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>
          <div>Overview content</div>
        </PlatformShell>
      </ThemeProvider>,
    )

    expect(screen.getByRole('button', { name: /notifica/i })).toBeVisible()
    expect(screen.getByRole('button', { name: /Abrir navega/i })).toBeVisible()
  })
})

describe('PlatformShell', () => {
  it.each([
    ['/platform', 'Visão geral'],
    ['/platform/tenants', 'Tenants'],
    ['/platform/system', 'Sistema'],
    ['/platform/plans', 'Planos'],
    ['/platform/finance', 'Financeiro'],
    ['/platform/tenants/new', 'Tenants'],
    ['/platform/admins/new', 'Usuários'],
  ] as const)('marks the current navigation item for %s', (pathname, name) => {
    vi.mocked(usePathname).mockReturnValue(pathname)
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>Content</PlatformShell>
      </ThemeProvider>,
    )
    expect(screen.getAllByRole('link', { name })[0]).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('link', { name: 'Usuários' })[0]).toHaveAttribute(
      'href',
      '/platform/admins',
    )
    vi.mocked(usePathname).mockReturnValue('/platform')
  })

  it('marks Overview as the active platform navigation item', () => {
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>
          <div>Overview content</div>
        </PlatformShell>
      </ThemeProvider>,
    )

    expect(screen.getAllByRole('link', { name: 'Visão geral' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getAllByText('Online')[0]).toBeVisible()
  })

  it('links the moderation queue and shows how many reviews are waiting', () => {
    useReviewModerationSummary.mockReturnValue({ data: { pending: 3 } })
    vi.mocked(usePathname).mockReturnValue('/platform/reviews')
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>Content</PlatformShell>
      </ThemeProvider>,
    )

    const link = screen.getAllByRole('link', { name: /^Moderação\s*3 avaliações pendentes$/ })[0]
    expect(link).toHaveAttribute('href', '/platform/reviews')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(within(link).getByText('3', { exact: true })).toHaveAttribute('aria-hidden', 'true')
    expect(within(link).getByText('3 avaliações pendentes')).toBeInTheDocument()
    vi.mocked(usePathname).mockReturnValue('/platform')
  })

  it('keeps the pending count in the name of the collapsed moderation link', () => {
    useReviewModerationSummary.mockReturnValue({ data: { pending: 1 } })
    act(() => useSidebarPreferencesStore.setState({ isCollapsed: true }))
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>Content</PlatformShell>
      </ThemeProvider>,
    )

    expect(
      screen.getAllByRole('link', { name: 'Moderação: 1 avaliação pendente' })[0],
    ).toHaveAttribute('href', '/platform/reviews')
    act(() => useSidebarPreferencesStore.setState({ isCollapsed: false }))
  })

  it('hides the moderation queue from platform roles that cannot moderate', () => {
    usePlatformActor.mockReturnValue({
      key: ['agent-1', 'AGENT'],
      enabled: true,
      canManage: false,
      canModerateReviews: false,
    })
    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>Content</PlatformShell>
      </ThemeProvider>,
    )

    expect(screen.queryByRole('link', { name: /Moderação/ })).not.toBeInTheDocument()
  })

  it('opens and closes the mobile platform navigation', async () => {
    const user = setupUser()

    render(
      <ThemeProvider theme={theme}>
        <PlatformShell>
          <div>Overview content</div>
        </PlatformShell>
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: /Abrir navegação da plataforma/ }))
    const closeNavigation = await screen.findByRole('button', {
      name: /Fechar navegação da plataforma/,
    })
    await user.click(closeNavigation)
    expect(
      screen.queryByRole('button', { name: /Fechar navegação da plataforma/ }),
    ).not.toBeInTheDocument()
  })
})
