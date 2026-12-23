import { vi } from 'vitest'

import type { PlatformPlanRepository } from '../../application/ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../../application/ports/platform-tenant-repository.port'
import type { SubscriptionGateway } from '../../application/ports/subscription-gateway.port'
import type {
  StoredTenantSubscription,
  SubscriptionPayerRecord,
  TenantSubscriptionRepository,
} from '../../application/ports/tenant-subscription-repository.port'
import type { PlatformPlan } from '../../types/platform-plan'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { TenantAccountType, TenantStatus } from '../../types/tenant-account'

const createdAt = new Date('2026-12-01T00:00:00.000Z')

export function subscriptionTenant(
  status: TenantStatus = 'TRIAL',
  accountType: TenantAccountType = 'BROKER',
): PlatformTenant {
  return {
    id: 't1',
    name: 'Conta A',
    slug: 'conta-a',
    accountType,
    status,
    canceledAt: null,
    billingExempt: false,
    createdAt,
  }
}

function plan(accountType: TenantAccountType, monthlyPrice: number, extraUnitPrice: number) {
  return {
    accountType,
    monthlyPrice,
    includedUnits: 10,
    extraUnitPrice,
    createdAt,
    updatedAt: createdAt,
    updatedBy: null,
  }
}

export const storedPlans: PlatformPlan[] = [
  plan('INDIVIDUAL', 49.99, 9.99),
  plan('BROKER', 99.99, 9.99),
  plan('AGENCY', 199.99, 19.99),
]

export function pendingSubscription(
  overrides: Partial<StoredTenantSubscription> = {},
): StoredTenantSubscription {
  return {
    tenantId: 't1',
    accountType: 'BROKER',
    monthlyPrice: 99.99,
    gatewayCustomerId: 'cus_1',
    gatewaySubscriptionId: 'sub_1',
    status: 'PENDING',
    activatedAt: null,
    ...overrides,
  }
}

export const payer: SubscriptionPayerRecord = {
  tenantName: 'Conta A',
  tenantCnpj: null,
  ownerEmail: 'dono@conta-a.com',
  ownerCpf: '529.982.247-25',
  ownerCnpj: null,
}

export const openPix = {
  paymentId: 'pay_1',
  value: 99.99,
  dueDate: '2026-12-17',
  encodedImage: 'base64-image',
  payload: '000201pix',
  expirationDate: '2026-12-18 23:59:59',
}

export const openCardCheckout = {
  paymentId: 'pay_1',
  value: 99.99,
  dueDate: '2026-12-17',
  url: 'https://sandbox.asaas.com/i/pay_1',
}

export function createTenants(found: PlatformTenant | null): PlatformTenantRepository {
  return {
    findMany: vi.fn(),
    findPage: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn().mockResolvedValue(found),
    updateAccount: vi.fn(),
    findStatusChanges: vi.fn(),
    countUsage: vi.fn(),
  }
}

export function createPlans(): PlatformPlanRepository {
  return { findAll: vi.fn().mockResolvedValue(storedPlans), update: vi.fn() }
}

export function createSubscriptions(
  overrides: Partial<TenantSubscriptionRepository> = {},
): TenantSubscriptionRepository {
  return {
    findByTenant: vi.fn().mockResolvedValue(null),
    findByGatewaySubscriptionId: vi.fn().mockResolvedValue(null),
    findPayer: vi.fn().mockResolvedValue(payer),
    findSubscribedTenantIds: vi.fn().mockResolvedValue(new Set()),
    create: vi.fn().mockImplementation(async (subscription) => ({
      ...subscription,
      status: 'PENDING',
      activatedAt: null,
    })),
    replace: vi.fn().mockImplementation(async (subscription) => ({
      ...subscription,
      status: 'PENDING',
      activatedAt: null,
    })),
    activate: vi.fn().mockResolvedValue(true),
    ...overrides,
  }
}

export function createGateway(overrides: Partial<SubscriptionGateway> = {}): SubscriptionGateway {
  return {
    createMonthlySubscription: vi
      .fn()
      .mockResolvedValue({ customerId: 'cus_1', subscriptionId: 'sub_1' }),
    isSubscriptionOpen: vi.fn().mockResolvedValue(true),
    updateSubscription: vi.fn().mockResolvedValue(undefined),
    findOpenPix: vi.fn().mockResolvedValue(openPix),
    findOpenCardCheckout: vi.fn().mockResolvedValue(openCardCheckout),
    ...overrides,
  }
}
