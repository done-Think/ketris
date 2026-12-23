import { screen, waitFor } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccessExpiryAlert } from '../../components/AccessExpiryAlert'
import { dashboardService } from '../../services/dashboard-service'
import { apiTenantPlan, apiTrialSubscription } from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: {
    getTenantPlan: vi.fn(),
    getTenantAccess: vi.fn(),
    getTenantSubscription: vi.fn(),
  },
}))

function mockSession(role: 'OWNER' | 'AGENT', accountType: 'INDIVIDUAL' | 'BROKER' | 'AGENCY') {
  vi.mocked(useSession).mockReturnValue({
    data: { tenantId: 'tenant-1', role, accountType, user: { id: 'user-1' } },
    status: 'authenticated',
    update: vi.fn(),
  } as unknown as ReturnType<typeof useSession>)
}

function mockAccessUntil(accessUntil: string | null, billingExempt = false) {
  vi.mocked(dashboardService.getTenantPlan).mockResolvedValue({
    plan: { ...apiTenantPlan, billingExempt },
  })
  vi.mocked(dashboardService.getTenantSubscription).mockResolvedValue({
    accessPlan: { ...apiTrialSubscription, accessUntil, billingExempt },
  })
}

async function expectNoWarning() {
  await waitFor(() => expect(dashboardService.getTenantSubscription).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
}

describe('AccessExpiryAlert', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-04-05T15:00:00.000Z'))
    mockSession('OWNER', 'BROKER')
    vi.mocked(dashboardService.getTenantPlan).mockReset()
    vi.mocked(dashboardService.getTenantSubscription).mockReset()
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({
        access: { trialEndsAt: null, trialExpired: false, suspended: false, accessUntil: null },
      })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows "Seu acesso vence em 3 dias"', async () => {
    mockAccessUntil('2027-04-08')
    renderWithProviders(<AccessExpiryAlert />)

    expect(await screen.findByText('Seu acesso vence em 3 dias')).toBeInTheDocument()
  })

  it('says the access ends today on the last day', async () => {
    mockAccessUntil('2027-04-05')
    renderWithProviders(<AccessExpiryAlert />)

    expect(await screen.findByText('Seu acesso vence hoje')).toBeInTheDocument()
  })

  it('shows the warning on the fifth day before', async () => {
    mockAccessUntil('2027-04-10')
    renderWithProviders(<AccessExpiryAlert />)

    expect(await screen.findByText('Seu acesso vence em 5 dias')).toBeInTheDocument()
  })

  it('shows no warning 6 days before', async () => {
    mockAccessUntil('2027-04-11')
    renderWithProviders(<AccessExpiryAlert />)

    await expectNoWarning()
  })

  it('shows no warning for an exempt account', async () => {
    mockAccessUntil('2027-04-07', true)
    renderWithProviders(<AccessExpiryAlert />)

    await expectNoWarning()
  })

  it('shows no warning to a broker who cannot pay', async () => {
    mockSession('AGENT', 'AGENCY')
    mockAccessUntil('2027-04-07')
    renderWithProviders(<AccessExpiryAlert />)

    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(dashboardService.getTenantSubscription).not.toHaveBeenCalled()
  })
})
