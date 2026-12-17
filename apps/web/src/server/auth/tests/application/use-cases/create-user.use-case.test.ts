import { describe, expect, it, vi } from 'vitest'

import { PlanLimitReachedError } from '@server/platform/domain/errors'

import { EmailAlreadyInUseError } from '../../../domain/errors'
import type { User } from '../../../domain/user.entity'
import type { PasswordHasher } from '../../../application/ports/password-hasher.port'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { CreateUserUseCase } from '../../../application/use-cases/create-user.use-case'
import { createMembershipPlanCapacity } from '../../fixtures/membership-plan-capacity'

const admin: User = {
  id: 'admin-1',
  tenantId: 'tenant-1',
  name: 'Admin',
  email: 'admin@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'OWNER',
  active: true,
  membershipApprovedAt: new Date(),
}

const createdUser: User = {
  id: 'user-2',
  tenantId: 'tenant-1',
  name: 'Ana Agente',
  email: 'ana@ketris.dev',
  passwordHash: 'hash-novo',
  role: 'AGENT',
  active: true,
  membershipApprovedAt: new Date(),
}

function createDeps(overrides?: {
  findById?: UserRepository['findById']
  findByEmail?: UserRepository['findByEmail']
  create?: UserRepository['create']
}) {
  const userRepository: UserRepository = {
    findManyByEmail: vi.fn(),

    findById:
      overrides?.findById ?? vi.fn().mockResolvedValue({ ...admin, tenantAccountType: 'AGENCY' }),
    findByEmail: overrides?.findByEmail ?? vi.fn().mockResolvedValue(null),
    findManyByTenant: vi.fn(),
    create: overrides?.create ?? vi.fn().mockResolvedValue(createdUser),
    update: vi.fn(),
    deactivate: vi.fn(),
    approveMembership: vi.fn(),
  }
  const passwordHasher: PasswordHasher = {
    compare: vi.fn(),
    hash: vi.fn().mockResolvedValue('hash-novo'),
  }

  return { userRepository, passwordHasher, planCapacity: createMembershipPlanCapacity() }
}

describe('CreateUserUseCase', () => {
  it('creates the user when the actor is OWNER and the e-mail does not exist in the tenant', async () => {
    const deps = createDeps()
    const useCase = new CreateUserUseCase(
      deps.userRepository,
      deps.passwordHasher,
      deps.planCapacity,
    )

    const result = await useCase.execute({
      actorId: 'admin-1',
      actorTenantId: admin.tenantId,
      actorRole: admin.role,
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
      role: 'AGENT',
    })

    expect(result).toEqual({
      id: createdUser.id,
      tenantId: createdUser.tenantId,
      name: createdUser.name,
      email: createdUser.email,
      avatarUrl: null,
      role: createdUser.role,
      active: createdUser.active,
      membershipApprovedAt: createdUser.membershipApprovedAt,
    })
    expect(result).not.toHaveProperty('passwordHash')
    expect(deps.passwordHasher.hash).toHaveBeenCalledWith('senha-longa-123')
    expect(deps.userRepository.create).toHaveBeenCalledWith({
      auditActor: { kind: 'USER', id: 'admin-1' },
      tenantId: admin.tenantId,
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      passwordHash: 'hash-novo',
      role: 'AGENT',
    })
  })

  it('throws ForbiddenError when the actor is not OWNER', async () => {
    const deps = createDeps()
    const useCase = new CreateUserUseCase(
      deps.userRepository,
      deps.passwordHasher,
      deps.planCapacity,
    )

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: admin.tenantId,
        actorRole: 'AGENT',
        name: 'Ana Agente',
        email: 'ana@ketris.dev',
        password: 'senha-longa-123',
        role: 'AGENT',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(deps.userRepository.create).not.toHaveBeenCalled()
  })

  it.each(['BROKER', 'INDIVIDUAL'] as const)(
    'throws ForbiddenError when the OWNER belongs to a %s account, which is not an agency',
    async (tenantAccountType) => {
      const deps = createDeps({
        findById: vi.fn().mockResolvedValue({ ...admin, tenantAccountType }),
      })
      const useCase = new CreateUserUseCase(
        deps.userRepository,
        deps.passwordHasher,
        deps.planCapacity,
      )

      await expect(
        useCase.execute({
          actorId: 'admin-1',
          actorTenantId: admin.tenantId,
          actorRole: 'OWNER',
          name: 'Ana Agente',
          email: 'ana@ketris.dev',
          password: 'senha-longa-123',
          role: 'AGENT',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
      expect(deps.userRepository.findById).toHaveBeenCalledWith('admin-1')
      expect(deps.userRepository.create).not.toHaveBeenCalled()
    },
  )

  it('throws EmailAlreadyInUseError when a user with the e-mail already exists in the same tenant', async () => {
    const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue(admin) })
    const useCase = new CreateUserUseCase(
      deps.userRepository,
      deps.passwordHasher,
      deps.planCapacity,
    )

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: admin.tenantId,
        actorRole: 'OWNER',
        name: 'Ana Agente',
        email: admin.email,
        password: 'senha-longa-123',
        role: 'AGENT',
      }),
    ).rejects.toThrow(EmailAlreadyInUseError)
    expect(deps.userRepository.create).not.toHaveBeenCalled()
  })

  it('checks for duplicates only in the actor tenant', async () => {
    const deps = createDeps()
    const useCase = new CreateUserUseCase(
      deps.userRepository,
      deps.passwordHasher,
      deps.planCapacity,
    )

    await useCase.execute({
      actorId: 'admin-1',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
      role: 'AGENT',
    })

    expect(deps.userRepository.findByEmail).toHaveBeenCalledWith('ana@ketris.dev', 'tenant-1')
  })

  it.each(['AGENT', 'OWNER'] as const)(
    'não cria %s quando a imobiliária atingiu o limite de corretores do plano',
    async (role) => {
      const deps = createDeps()
      const planCapacity = createMembershipPlanCapacity(
        vi.fn().mockRejectedValue(new PlanLimitReachedError('BROKERS')),
      )

      await expect(
        new CreateUserUseCase(deps.userRepository, deps.passwordHasher, planCapacity).execute({
          actorId: 'admin-1',
          actorTenantId: admin.tenantId,
          actorRole: admin.role,
          name: 'Ana Agente',
          email: 'ana@ketris.dev',
          password: 'senha-longa-123',
          role,
        }),
      ).rejects.toMatchObject({ status: 409, code: 'PLAN_LIMIT_REACHED' })
      expect(planCapacity.assertCanAddBroker).toHaveBeenCalledWith(admin.tenantId)
      expect(deps.userRepository.create).not.toHaveBeenCalled()
    },
  )

  it('cria o proprietário de imóvel sem consultar o limite de corretores', async () => {
    const deps = createDeps()

    await new CreateUserUseCase(
      deps.userRepository,
      deps.passwordHasher,
      deps.planCapacity,
    ).execute({
      actorId: 'admin-1',
      actorTenantId: admin.tenantId,
      actorRole: admin.role,
      name: 'Paulo Proprietário',
      email: 'paulo@ketris.dev',
      password: 'senha-longa-123',
      role: 'PROPERTY_OWNER',
    })

    expect(deps.planCapacity.assertCanAddBroker).not.toHaveBeenCalled()
    expect(deps.userRepository.create).toHaveBeenCalledOnce()
  })
})
