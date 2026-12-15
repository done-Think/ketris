import { BaseService } from '@shared/lib/api/base-service'

import type { ApiAgencyOnboarding } from '../types/agency-onboarding'
import type { ApiAgencyOverview } from '../types/agency-service'
import type { ApiDashboardOverview } from '../types/service'

export class DashboardService extends BaseService {
  getOverview(): Promise<ApiDashboardOverview> {
    return this.http.get<ApiDashboardOverview>('/dashboard/overview')
  }

  getAgencyOverview(): Promise<ApiAgencyOverview> {
    return this.http.get<ApiAgencyOverview>('/agency-dashboard/overview')
  }

  getAgencyOnboarding(): Promise<ApiAgencyOnboarding> {
    return this.http.get<ApiAgencyOnboarding>('/agency-dashboard/onboarding')
  }

  dismissAgencyOnboarding(): Promise<ApiAgencyOnboarding> {
    return this.http.post<ApiAgencyOnboarding>('/agency-dashboard/onboarding/dismiss')
  }
}

export const dashboardService = new DashboardService()
