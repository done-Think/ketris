import { describe, expect, it, vi } from 'vitest'

import { DashboardService } from '../../services/dashboard-service'
import {
  apiAgencyOnboarding,
  apiAgencyOverview,
  apiDashboardOverview,
  apiTenantPlan,
} from '../fixtures/dashboard'

describe('DashboardService', () => {
  it('busca os dois resumos pelos endpoints agregados', async () => {
    const http = { get: vi.fn() }
    http.get.mockResolvedValueOnce(apiDashboardOverview).mockResolvedValueOnce(apiAgencyOverview)
    const service = new DashboardService(http as never)

    await expect(service.getOverview()).resolves.toBe(apiDashboardOverview)
    await expect(service.getAgencyOverview()).resolves.toBe(apiAgencyOverview)
    expect(http.get).toHaveBeenNthCalledWith(1, '/dashboard/overview')
    expect(http.get).toHaveBeenNthCalledWith(2, '/agency-dashboard/overview')
  })

  it('fetches the plan of the signed-in account', async () => {
    const http = { get: vi.fn().mockResolvedValue({ plan: apiTenantPlan }) }
    const service = new DashboardService(http as never)

    await expect(service.getTenantPlan()).resolves.toEqual({ plan: apiTenantPlan })
    expect(http.get).toHaveBeenCalledWith('/tenants/current/plan')
  })

  it('busca os planos, lê e inicia a assinatura da conta logada', async () => {
    const http = { get: vi.fn(), post: vi.fn().mockResolvedValue({}) }
    http.get.mockResolvedValue({})
    const service = new DashboardService(http as never)

    await service.getTenantPlanOptions()
    await service.getTenantSubscription()
    await service.startTenantSubscription('CREDIT_CARD')

    expect(http.get).toHaveBeenNthCalledWith(1, '/tenants/current/plans')
    expect(http.get).toHaveBeenNthCalledWith(2, '/tenants/current/subscription')
    expect(http.post).toHaveBeenCalledWith('/tenants/current/subscription', {
      paymentMethod: 'CREDIT_CARD',
    })
  })

  it('busca o acesso da conta logada', async () => {
    const access = { trialEndsAt: '2026-12-10T12:00:00.000Z', trialExpired: true }
    const http = { get: vi.fn().mockResolvedValue({ access }) }
    const service = new DashboardService(http as never)

    await expect(service.getTenantAccess()).resolves.toEqual({ access })
    expect(http.get).toHaveBeenCalledWith('/tenants/current/access')
  })

  it('busca e dispensa os primeiros passos da imobiliária', async () => {
    const http = { get: vi.fn(), post: vi.fn() }
    const dismissed = { ...apiAgencyOnboarding, dismissed: true }
    http.get.mockResolvedValueOnce(apiAgencyOnboarding)
    http.post.mockResolvedValueOnce(dismissed)
    const service = new DashboardService(http as never)

    await expect(service.getAgencyOnboarding()).resolves.toBe(apiAgencyOnboarding)
    await expect(service.dismissAgencyOnboarding()).resolves.toBe(dismissed)
    expect(http.get).toHaveBeenCalledWith('/agency-dashboard/onboarding')
    expect(http.post).toHaveBeenCalledWith('/agency-dashboard/onboarding/dismiss')
  })
})
