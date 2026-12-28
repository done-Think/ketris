import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HiddenWhileOverdue } from '../../components/HiddenWhileOverdue'
import { dashboardService } from '../../services/dashboard-service'
import { renderWithProviders } from '@/test/render'

const mocks = vi.hoisted(() => ({ role: 'OWNER' }))

vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { scope: 'tenant', tenantId: 'tenant-1', role: mocks.role, user: { id: 'user-1' } },
  }),
}))
vi.mock('../../services/dashboard-service', () => ({
  dashboardService: { getTenantAccess: vi.fn() },
}))

function renderCard() {
  renderWithProviders(
    <HiddenWhileOverdue>
      <div>instagram-card</div>
    </HiddenWhileOverdue>,
  )
}

describe('HiddenWhileOverdue', () => {
  beforeEach(() => {
    mocks.role = 'OWNER'
    vi.mocked(dashboardService.getTenantAccess).mockReset()
  })

  it.each(['OWNER', 'AGENT'])(
    'hides the content from the %s of an overdue account',
    async (role) => {
      mocks.role = role
      vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
        access: { trialEndsAt: null, trialExpired: false, suspended: true, accessUntil: null },
      })
      renderCard()

      await waitFor(() => expect(dashboardService.getTenantAccess).toHaveBeenCalled())
      await expect(screen.findByText('instagram-card', {}, { timeout: 300 })).rejects.toThrow()
    },
  )

  it('shows the content once the access says the account is not overdue', async () => {
    vi.mocked(dashboardService.getTenantAccess).mockResolvedValue({
      access: { trialEndsAt: null, trialExpired: false, suspended: false, accessUntil: null },
    })
    renderCard()

    expect(await screen.findByText('instagram-card')).toBeInTheDocument()
  })

  it('shows the content to roles the overdue rule does not restrict', async () => {
    mocks.role = 'RENTER'
    renderCard()

    expect(await screen.findByText('instagram-card')).toBeInTheDocument()
    expect(dashboardService.getTenantAccess).not.toHaveBeenCalled()
  })
})
