import { isLockedForBillingExempt } from '@shared/contracts/platform/billing-exempt'
import { isSystemTenant } from '@shared/contracts/platform/system-tenants'

import {
  BillingExemptStatusConflictError,
  SystemTenantProtectedError,
  TenantAccountChangedConcurrentlyError,
  TenantNotFoundError,
} from '../../domain/errors'
import type { PlatformTenant } from '../../types/platform-tenant'
import { resolveCanceledAt, resolveTrialEndsAt } from '../../domain/tenant-account'
import type { PlatformTenantRepository } from '../ports/platform-tenant-repository.port'
import type { UpdateTenantAccountInput } from '../../types/use-case-inputs'

export class UpdateTenantAccountUseCase {
  constructor(
    private readonly platformTenantRepository: PlatformTenantRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: UpdateTenantAccountInput): Promise<PlatformTenant> {
    const tenant = await this.platformTenantRepository.findById(input.tenantId)

    if (!tenant) {
      throw new TenantNotFoundError()
    }

    // Suspending or retyping the system tenant would lock out every renter of every agency.
    if (isSystemTenant(tenant.slug)) {
      throw new SystemTenantProtectedError()
    }

    const now = this.now()
    const statusChanged = tenant.status !== input.status
    const billingExempt = input.billingExempt ?? tenant.billingExempt
    if (billingExempt && isLockedForBillingExempt(input.status))
      throw new BillingExemptStatusConflictError()
    const updated = await this.platformTenantRepository.updateAccount(
      tenant.id,
      {
        accountType: tenant.accountType,
        status: tenant.status,
        billingExempt: tenant.billingExempt,
      },
      {
        accountType: input.accountType,
        status: input.status,
        canceledAt: resolveCanceledAt(tenant, input.status, now),
        trialEndsAt: resolveTrialEndsAt(tenant, input.status, now),
        billingExempt,
      },
      statusChanged
        ? {
            fromStatus: tenant.status,
            toStatus: input.status,
            changedAt: now,
            changedById: input.actorId,
          }
        : null,
      billingExempt !== tenant.billingExempt
        ? { changedAt: now, changedById: input.actorId }
        : null,
    )

    if (!updated) {
      if (!(await this.platformTenantRepository.findById(tenant.id))) {
        throw new TenantNotFoundError()
      }
      throw new TenantAccountChangedConcurrentlyError()
    }

    return updated
  }
}
