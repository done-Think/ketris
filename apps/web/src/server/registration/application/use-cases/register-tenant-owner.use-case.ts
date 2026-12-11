import {
  accountTypeForProfile,
  SELF_REGISTERED_TENANT_STATUS,
} from '../../domain/tenant-owner-profile'
import { trialEndsAtFrom } from '@shared/contracts/platform/subscription'

import { assertTermsAccepted } from '../../domain/registration-policy'
import type { RegisterTenantOwnerInput } from '../../types/use-case-inputs'
import type { RegisterTenantOwnerOutput } from '../../types/use-case-outputs'
import type { RegistrationPasswordHasher } from '../ports/registration-password-hasher.port'
import type { RegistrationRepository } from '../ports/registration-repository.port'

export class RegisterTenantOwnerUseCase {
  constructor(
    private readonly accounts: RegistrationRepository,
    private readonly passwords: RegistrationPasswordHasher,
  ) {}

  async execute(input: RegisterTenantOwnerInput): Promise<RegisterTenantOwnerOutput> {
    assertTermsAccepted(input.acceptTerms)
    const passwordHash = await this.passwords.hash(input.password)
    const now = new Date()
    const { user } = await this.accounts.createTenantWithAdmin({
      tenantName: input.companyName?.trim() || input.fullName,
      adminName: input.fullName,
      email: input.email,
      passwordHash,
      accountType: accountTypeForProfile(input.profile),
      status: SELF_REGISTERED_TENANT_STATUS,
      trialEndsAt: trialEndsAtFrom(now),
      phone: input.phone,
      creci: input.creci,
      cpf: input.cpf,
      document: input.document,
      cnpj: input.cnpj,
      termsAcceptedAt: now,
      createBrokerProfile: input.profile === 'broker',
    })
    return { email: user.email, tenantId: user.tenantId, pendingApproval: false }
  }
}
