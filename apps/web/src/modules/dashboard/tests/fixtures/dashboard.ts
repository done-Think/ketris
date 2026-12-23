import type { ApiAgencyOnboarding } from '../../types/agency-onboarding'
import type { ApiAgencyOverview } from '../../types/agency-service'
import type { AgencyActivity, AgencyTopBroker } from '../../types/agency-overview'
import type { DashboardRecentLead, DashboardUpcomingActivity } from '../../types/dashboard-overview'
import type { ApiDashboardOverview } from '../../types/service'
import type { ApiTenantAccess } from '../../types/tenant-access'
import type {
  ApiSubscriptionCardCheckout,
  ApiSubscriptionPix,
  ApiTenantPlan,
  ApiTenantPlanOption,
  ApiTenantSubscription,
} from '../../types/tenant-plan'

export const apiDashboardOverview: ApiDashboardOverview = {
  metrics: {
    activeLeads: 6,
    activeLeadsCreatedToday: 2,
    visitsThisMonth: 4,
    visitsToday: 1,
    openProposals: 3,
    proposalsAwaitingResponse: 1,
  },
  recentLeads: [
    {
      id: 'lead-1',
      name: 'Carlos Lima',
      phone: '(11) 90000-0000',
      interest: 'Apartamento 2 quartos',
      budget: 'Até R$ 3.000',
      source: 'WEBSITE',
      stage: 'NEW',
      notes: null,
      createdAt: '2026-10-20T12:00:00.000Z',
    },
  ],
  upcomingActivities: [
    {
      id: 'event-1',
      title: 'Visita ao apartamento Batel',
      kind: 'VISIT',
      start: '2026-10-21T13:00:00.000Z',
      end: '2026-10-21T14:00:00.000Z',
      participantName: 'Ana',
      participantPhone: '(11) 98888-0000',
      notes: null,
      propertyId: 'property-1',
      propertyReference: 'Apto Batel',
      property: {
        id: 'property-1',
        title: 'Apartamento Batel',
        price: 3200,
        address: { street: 'Rua Bispo', number: '10', neighborhood: 'Batel', city: 'Curitiba' },
      },
    },
  ],
}

export const apiAgencyOverview: ApiAgencyOverview = {
  kpis: {
    portfolioCount: 42,
    newPropertiesThisMonth: 2,
    activeBrokersCount: 7,
    receivedLeadsThisMonth: 9,
    receivedLeadsPreviousPeriod: 5,
    monthlyRevenue: 12000,
    overdueTotal: 450,
    occupancyPercentage: 80,
  },
  revenueSeries: [],
  topBrokers: [],
  recentActivities: [
    {
      id: 'activity-1',
      type: 'LEAD',
      brokerName: 'Bruna',
      detail: 'Carlos',
      occurredAt: '2026-10-20T12:00:00.000Z',
    },
  ],
}

export const upcomingActivity: DashboardUpcomingActivity = {
  id: 'event-1',
  startsAt: '2026-10-21T13:00:00.000Z',
  title: 'Visita ao apartamento Batel',
  contact: 'Ana',
  phone: '(11) 98888-0000',
  accent: 'magenta',
  notes: '',
  propertyId: 'property-1',
  propertyReference: 'Apto Batel',
  property: {
    title: 'Apartamento Batel',
    address: 'Rua Bispo, 10 - Batel, Curitiba',
    price: 3200,
  },
}

export const recentLead: DashboardRecentLead = {
  id: 'lead-1',
  name: 'Carlos Lima',
  phone: '(11) 90000-0000',
  interest: 'Apartamento 2 quartos',
  budget: 'Até R$ 3.000',
  source: 'WEBSITE',
  status: 'new',
  notes: '',
}

export const agencyActivity: AgencyActivity = {
  id: 'activity-1',
  broker: 'Bruna',
  detail: 'Carlos',
  occurredAtLabel: '20/10/2026, 09:00',
  tone: 'lead',
}

export const topBroker: AgencyTopBroker = {
  id: 'broker-1',
  name: 'Marina Souza',
  profileId: 'broker-1',
  hasPublicProfile: true,
  sales: 2,
  revenue: 'R$ 5.000,00',
  avatarUrl: null,
  recentSales: [
    {
      id: 'contract-1',
      propertyId: 'property-1',
      property: 'Apartamento Batel',
      location: 'Batel, Curitiba',
      value: 'R$ 3.000,00',
      closedAt: '20/09/2026',
    },
  ],
}

export const apiTenantPlan: ApiTenantPlan = {
  accountType: 'INDIVIDUAL',
  status: 'ACTIVE',
  billingExempt: false,
  monthlyPrice: 49.99,
  extraUnitPrice: 0,
  capacity: {
    usageUnit: 'PROPERTIES',
    used: 2,
    includedUnits: 2,
    remainingUnits: 0,
    blocksOverage: true,
    state: 'LIMIT_REACHED',
  },
  monthlyCharge: {
    usageUnit: 'PROPERTIES',
    usage: 2,
    includedUnits: 2,
    extraUnits: 0,
    basePrice: 49.99,
    extraAmount: 0,
    total: 49.99,
  },
}

export const apiExpiredTrialAccess: ApiTenantAccess = {
  trialEndsAt: '2026-12-10T15:00:00.000Z',
  trialExpired: true,
  suspended: false,
  accessUntil: null,
}

export const apiAgencyOnboarding: ApiAgencyOnboarding = {
  steps: [
    { key: 'PUBLISH_PROFILE', completed: true },
    { key: 'INVITE_TEAM', completed: false },
    { key: 'ADD_PROPERTY', completed: false },
    { key: 'CREATE_CONTRACT', completed: false },
  ],
  dismissed: false,
}

export const apiTenantPlanOptions: ApiTenantPlanOption[] = [
  {
    accountType: 'INDIVIDUAL',
    usageUnit: 'PROPERTIES',
    monthlyPrice: 49.99,
    includedUnits: 10,
    extraUnitPrice: 9.99,
    current: true,
  },
  {
    accountType: 'BROKER',
    usageUnit: 'PROPERTIES',
    monthlyPrice: 99.99,
    includedUnits: 10,
    extraUnitPrice: 9.99,
    current: false,
  },
  {
    accountType: 'AGENCY',
    usageUnit: 'BROKERS',
    monthlyPrice: 199.99,
    includedUnits: 10,
    extraUnitPrice: 19.99,
    current: false,
  },
]

export const apiTrialSubscription: ApiTenantSubscription = {
  accessUntil: null,
  hasAccess: true,
  billingExempt: false,
  monthlyPrice: 49.99,
  paymentAvailable: true,
  pendingPaymentId: null,
  pendingValue: null,
  pendingDueDate: null,
}

export const apiSubscriptionCardCheckout: ApiSubscriptionCardCheckout = {
  paymentId: 'pay_1',
  value: 49.99,
  dueDate: '2026-12-17',
  url: 'https://sandbox.asaas.com/i/pay_1',
}

export const apiSubscriptionPix: ApiSubscriptionPix = {
  paymentId: 'pay_1',
  value: 49.99,
  dueDate: '2026-12-17',
  encodedImage: 'aW1hZ2Vt',
  payload: '00020126580014br.gov.bcb.pix',
  expirationDate: '2026-12-18 23:59:59',
}
