import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TrialLastDayDialog } from '../../components/TrialLastDayDialog'
import { dashboardService } from '../../services/dashboard-service'
import type { ApiTenantAccess } from '../../types/tenant-access'
import { apiTenantPlan, apiTrialSubscription } from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

const mocks = vi.hoisted(() => ({ role: 'OWNER' }))

vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: {
      scope: 'tenant',
      tenantId: 'tenant-1',
      role: mocks.role,
      accountType: 'INDIVIDUAL',
      user: { id: 'user-1' },
    },
  }),
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: {
    getTenantAccess: vi.fn(),
    getTenantPlan: vi.fn(),
    getTenantSubscription: vi.fn(),
    startTenantSubscription: vi.fn(),
  },
}))

const trialAccess: ApiTenantAccess = {
  accessUntil: null,
  suspended: false,
  trialEndsAt: '2027-04-10T23:00:00.000Z',
  trialExpired: false,
}
const dismissalKey = 'ketris.dashboard.trialLastDay.tenant-1.2027-04-10'

function renderOn(instant: string) {
  vi.setSystemTime(new Date(instant))
  return renderWithProviders(<TrialLastDayDialog />)
}

describe('TrialLastDayDialog', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    window.localStorage.clear()
    mocks.role = 'OWNER'
    vi.mocked(dashboardService.getTenantAccess)
      .mockReset()
      .mockResolvedValue({ access: trialAccess })
    vi.mocked(dashboardService.getTenantPlan).mockReset().mockResolvedValue({ plan: apiTenantPlan })
    vi.mocked(dashboardService.getTenantSubscription)
      .mockReset()
      .mockResolvedValue({ accessPlan: apiTrialSubscription })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows on the last trial day with the plan price and the pay button', async () => {
    renderOn('2027-04-10T15:00:00.000Z')

    const dialog = await screen.findByRole('dialog', { name: 'Seu teste grátis termina hoje' })
    expect(dialog).toHaveTextContent('49,99 por mês')
    expect(screen.getByRole('button', { name: 'Pagar 1 mês' })).toBeVisible()
  })

  it('does not show the day before the last trial day', async () => {
    renderOn('2027-04-09T15:00:00.000Z')

    await waitFor(() => expect(dashboardService.getTenantSubscription).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not show to a member who cannot pay the plan', async () => {
    mocks.role = 'AGENT'
    renderOn('2027-04-10T15:00:00.000Z')

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closing still hides it for the rest of the day', async () => {
    const view = renderOn('2027-04-10T15:00:00.000Z')

    await userEvent.click(await screen.findByRole('button', { name: 'Continuar no teste' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.localStorage.getItem(dismissalKey)).toBe('dismissed')
    view.unmount()
    renderWithProviders(<TrialLastDayDialog />)
    await waitFor(() => expect(dashboardService.getTenantSubscription).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the payment dialog from the pay button', async () => {
    renderOn('2027-04-10T15:00:00.000Z')

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))

    expect(await screen.findByRole('dialog', { name: 'Pagar 1 mês' })).toBeVisible()
  })

  it('pay button hides the window without persisting the dismissal', async () => {
    renderOn('2027-04-10T15:00:00.000Z')

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))

    expect(await screen.findByRole('dialog', { name: 'Pagar 1 mês' })).toBeVisible()
    expect(
      screen.queryByRole('dialog', { name: 'Seu teste grátis termina hoje' }),
    ).not.toBeInTheDocument()
    expect(window.localStorage.getItem(dismissalKey)).toBeNull()
  })

  it('window shows again after remount when payment did not come in', async () => {
    const view = renderOn('2027-04-10T15:00:00.000Z')

    await userEvent.click(await screen.findByRole('button', { name: 'Pagar 1 mês' }))
    await screen.findByRole('dialog', { name: 'Pagar 1 mês' })
    view.unmount()
    renderWithProviders(<TrialLastDayDialog />)

    expect(
      await screen.findByRole('dialog', { name: 'Seu teste grátis termina hoje' }),
    ).toBeVisible()
  })
})
