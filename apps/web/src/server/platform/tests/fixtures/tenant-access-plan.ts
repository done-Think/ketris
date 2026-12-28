import { vi } from 'vitest'

import type {
  AccessPaymentGateway,
  AccessPaymentState,
  AccessPaymentStatus,
} from '../../application/ports/access-payment-gateway.port'
import type { PlatformPlanRepository } from '../../application/ports/platform-plan-repository.port'
import type { PlatformTenantRepository } from '../../application/ports/platform-tenant-repository.port'
import type {
  AccessPayer,
  StoredAccessPayment,
  TenantAccessPaymentRepository,
} from '../../application/ports/tenant-access-payment-repository.port'
import type { PlatformPlan } from '../../types/platform-plan'
import type { PlatformTenant } from '../../types/platform-tenant'
import type { TenantAccountType } from '../../types/tenant-account'

const createdAt = new Date('2026-12-01T00:00:00.000Z')

export function accessTenant(overrides: Partial<PlatformTenant> = {}): PlatformTenant {
  return {
    id: 't1',
    name: 'Conta A',
    slug: 'conta-a',
    accountType: 'BROKER',
    status: 'TRIAL',
    canceledAt: null,
    billingExempt: false,
    accessUntil: null,
    createdAt,
    ...overrides,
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

export const accessPayer: AccessPayer = {
  name: 'Conta A',
  email: 'dono@conta-a.com',
  cpfCnpj: '52998224725',
  locale: null,
}

export function pendingAccessPayment(
  overrides: Partial<StoredAccessPayment> = {},
): StoredAccessPayment {
  return {
    gatewayPaymentId: 'pay_1',
    tenantId: 't1',
    gatewayCustomerId: 'cus_1',
    value: 99.99,
    status: 'PENDING',
    dueDate: null,
    createdAt,
    ...overrides,
  }
}

export const accessPix = {
  paymentId: 'pay_1',
  value: 99.99,
  dueDate: '2026-12-17',
  encodedImage: 'base64-image',
  payload: '000201pix',
  expirationDate: '2026-12-18 23:59:59',
}

export const accessCheckout = {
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

export function createPlans(plans: PlatformPlan[] = storedPlans): PlatformPlanRepository {
  return { findAll: vi.fn().mockResolvedValue(plans), update: vi.fn() }
}

export function createAccessPayments(
  overrides: Partial<TenantAccessPaymentRepository> = {},
): TenantAccessPaymentRepository {
  return {
    findPending: vi.fn().mockResolvedValue(null),
    findByGatewayPaymentId: vi.fn().mockResolvedValue(null),
    findPayer: vi.fn().mockResolvedValue(accessPayer),
    findCustomerId: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue('CREATED'),
    cancel: vi.fn().mockResolvedValue(undefined),
    markPaid: vi.fn().mockResolvedValue(null),
    findChargeCandidates: vi.fn().mockResolvedValue([]),
    findExpiredPending: vi.fn().mockResolvedValue([]),
    ...overrides,
  }
}

export function accessPaymentStatus(state: AccessPaymentState): AccessPaymentStatus {
  return { state, paidAt: null, paymentMethod: null }
}

export function createAccessGateway(
  overrides: Partial<AccessPaymentGateway> = {},
): AccessPaymentGateway {
  return {
    findOrCreateCustomer: vi.fn().mockResolvedValue('cus_1'),
    createPayment: vi.fn().mockResolvedValue(accessCheckout),
    paymentState: vi.fn().mockResolvedValue(accessPaymentStatus('OPEN')),
    switchToPix: vi.fn().mockResolvedValue(accessPix),
    setBillingType: vi.fn().mockResolvedValue(accessCheckout),
    cancelPayment: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}
