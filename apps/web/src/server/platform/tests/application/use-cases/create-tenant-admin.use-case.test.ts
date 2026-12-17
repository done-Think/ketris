import { describe, expect, it, vi } from 'vitest'

import { EmailAlreadyInUseError } from '@server/auth/domain/errors'
import type { User } from '@server/auth/domain/user.entity'
import type { PasswordHasher } from '@server/auth/application/ports/password-hasher.port'
import type { UserRepository } from '@server/auth/application/ports/user-repository.port'

import { TenantNotFoundError } from '../../../domain/errors'
import type { TenantSummary } from '../../../types/tenant-summary'
import type { TenantRepository } from '../../../application/ports/tenant-repository.port'
import { CreateTenantAdminUseCase } from '../../../application/use-cases/create-tenant-admin.use-case'

const tenant: TenantSummary = {
  id: 't1',
  name: 'Imobiliária A',
  slug: 'imobiliaria-a',
  createdAt: new Date(),
}

const createdAdmin: User = {
  id: 'u1',
  tenantId: 't1',
  name: 'Admin da Imobiliária',
  email: 'admin@imobiliaria-a.dev',
  passwordHash: 'hash-novo',
  role: 'OWNER',
  active: true,
  membershipApprovedAt: new Date(),
}

function createDeps(overrides?: {
  findById?: TenantRepository['findById']
  findByEmail?: UserRepository['findByEmail']
}) {
  const tenantRepository: TenantRepository = {
    findBySlug: vi.fn(),
    findById: overrides?.findById ?? vi.fn().mockResolvedValue(tenant),
    create: vi.fn(),
    searchByName: vi.fn(),
  }
  const userRepository: UserRepository = {
    findManyByEmail: vi.fn(),

    findById: vi.fn(),
    findByEmail: overrides?.findByEmail ?? vi.fn().mockResolvedValue(null),
    findManyByTenant: vi.fn(),
    create: vi.fn().mockResolvedValue(createdAdmin),
    update: vi.fn(),
    deactivate: vi.fn(),
    approveMembership: vi.fn(),
  }
  const passwordHasher: PasswordHasher = {
    compare: vi.fn(),
    hash: vi.fn().mockResolvedValue('hash-novo'),
  }

  return { tenantRepository, userRepository, passwordHasher }
}

describe('CreateTenantAdminUseCase', () => {
  it('creates the admin of the given tenant, always with role ADMIN', async () => {
    const deps = createDeps()
    const useCase = new CreateTenantAdminUseCase(
      deps.tenantRepository,
      deps.userRepository,
      deps.passwordHasher,
    )

    const result = await useCase.execute({
      tenantId: tenant.id,
      name: 'Admin da Imobiliária',
      email: 'admin@imobiliaria-a.dev',
      password: 'senha-longa-123',
    })

    expect(result.role).toBe('OWNER')
    expect(deps.userRepository.create).toHaveBeenCalledWith({
      auditActor: { kind: 'SYSTEM' },
      tenantId: tenant.id,
      name: 'Admin da Imobiliária',
      email: 'admin@imobiliaria-a.dev',
      passwordHash: 'hash-novo',
      role: 'OWNER',
    })
  })

  it('throws TenantNotFoundError when the tenant does not exist', async () => {
    const deps = createDeps({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new CreateTenantAdminUseCase(
      deps.tenantRepository,
      deps.userRepository,
      deps.passwordHasher,
    )

    await expect(
      useCase.execute({
        tenantId: 'inexistente',
        name: 'X',
        email: 'x@x.dev',
        password: 'senha-longa-123',
      }),
    ).rejects.toThrow(TenantNotFoundError)
    expect(deps.userRepository.create).not.toHaveBeenCalled()
  })

  it('throws EmailAlreadyInUseError when the e-mail already exists in the chosen tenant', async () => {
    const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue(createdAdmin) })
    const useCase = new CreateTenantAdminUseCase(
      deps.tenantRepository,
      deps.userRepository,
      deps.passwordHasher,
    )

    await expect(
      useCase.execute({
        tenantId: tenant.id,
        name: 'X',
        email: createdAdmin.email,
        password: 'senha-longa-123',
      }),
    ).rejects.toThrow(EmailAlreadyInUseError)
    expect(deps.userRepository.create).not.toHaveBeenCalled()
  })

  it('allows creating even when the tenant already has an admin (no single-window restriction)', async () => {
    const deps = createDeps()
    const useCase = new CreateTenantAdminUseCase(
      deps.tenantRepository,
      deps.userRepository,
      deps.passwordHasher,
    )

    await expect(
      useCase.execute({
        tenantId: tenant.id,
        name: 'Segundo Admin',
        email: 'segundo@imobiliaria-a.dev',
        password: 'senha-longa-123',
      }),
    ).resolves.toBeDefined()
  })
})
