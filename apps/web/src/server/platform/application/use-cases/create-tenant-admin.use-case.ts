import { EmailAlreadyInUseError } from '@server/auth/domain/errors'
import { toAuthenticatedUser } from '../../../auth/application/authenticated-user'
import type { PasswordHasher } from '@server/auth/application/ports/password-hasher.port'
import type { UserRepository } from '@server/auth/application/ports/user-repository.port'

import { isSystemTenant } from '@shared/contracts/platform/system-tenants'

import { SystemTenantProtectedError, TenantNotFoundError } from '../../domain/errors'
import type { TenantRepository } from '../ports/tenant-repository.port'
import type { CreateTenantAdminInput, CreateTenantAdminOutput } from '../../types/use-case-inputs'

export class CreateTenantAdminUseCase {
  constructor(
    private readonly tenantRepository: TenantRepository,
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: CreateTenantAdminInput): Promise<CreateTenantAdminOutput> {
    const tenant = await this.tenantRepository.findById(input.tenantId)

    if (!tenant) {
      throw new TenantNotFoundError()
    }

    // An OWNER of the system tenant could list every renter of the platform.
    if (isSystemTenant(tenant.slug)) {
      throw new SystemTenantProtectedError()
    }

    const existing = await this.userRepository.findByEmail(input.email, input.tenantId)

    if (existing) {
      throw new EmailAlreadyInUseError()
    }

    const passwordHash = await this.passwordHasher.hash(input.password)

    const created = await this.userRepository.create({
      tenantId: tenant.id,
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'OWNER',
      auditActor: input.actorId
        ? { kind: 'PLATFORM_ADMIN', id: input.actorId }
        : { kind: 'SYSTEM' },
    })

    return toAuthenticatedUser(created)
  }
}
