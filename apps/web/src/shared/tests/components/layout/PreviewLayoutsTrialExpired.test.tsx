import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ChargesPreviewLayout from '@/app/[locale]/(dashboard-preview)/dashboard/finance/charges/layout'
import MaintenancePreviewLayout from '@/app/[locale]/(dashboard-preview)/dashboard/maintenance/layout'

const { scopedNamespaces, requireDashboardFeatureMock } = vi.hoisted(() => ({
  scopedNamespaces: [] as string[][],
  requireDashboardFeatureMock: vi.fn(),
}))

vi.mock('@/i18n/scoped-messages', () => ({
  ScopedMessages: ({ namespaces, children }: { namespaces: string[]; children: ReactNode }) => {
    scopedNamespaces.push(namespaces)
    return children
  },
}))
vi.mock('@shared/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@modules/dashboard', () => ({
  TrialExpiredDialog: () => <div>trial-expired-dialog</div>,
  OverdueAccountDialog: () => <div>overdue-account-dialog</div>,
  TrialLastDayDialog: () => <div>trial-last-day-dialog</div>,
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'app.ketris.test' }) }))
vi.mock('@server/auth/session/get-request-session', () => ({
  getRequestSession: async () => ({ scope: 'tenant', tenantId: 'tenant-1', role: 'OWNER' }),
}))
vi.mock('@server/auth/session/local-dashboard-preview', () => ({
  isLocalDashboardPreview: () => false,
}))
vi.mock('@server/auth/session/require-dashboard-feature', () => ({
  requireDashboardFeature: requireDashboardFeatureMock,
}))

describe('Preview dashboard layouts after the trial ends', () => {
  beforeEach(() => {
    scopedNamespaces.length = 0
    requireDashboardFeatureMock.mockReset()
  })

  it.each([
    ['charges', ChargesPreviewLayout],
    ['maintenance', MaintenancePreviewLayout],
  ] as const)('shows the trial expired dialog on the %s screens', async (feature, Layout) => {
    const result = await Layout({
      params: Promise.resolve({ locale: 'pt-BR' }),
      children: <div>Protected content</div>,
    })
    render(result)

    expect(screen.getByText('trial-expired-dialog')).toBeInTheDocument()
    expect(screen.getByText('overdue-account-dialog')).toBeInTheDocument()
    expect(screen.getByText('trial-last-day-dialog')).toBeInTheDocument()
    expect(screen.getByText('Protected content')).toBeInTheDocument()
    expect(scopedNamespaces[0]).toEqual(
      expect.arrayContaining([
        'dashboard.trialExpired',
        'dashboard.overdueAccount',
        'dashboard.plan',
      ]),
    )
    expect(requireDashboardFeatureMock).toHaveBeenCalledWith(feature)
  })
})
