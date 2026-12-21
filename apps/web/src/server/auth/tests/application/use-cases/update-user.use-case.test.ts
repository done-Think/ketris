import { describe, expect, it, vi } from 'vitest'

import { PlanLimitReachedError } from '@server/platform/domain/errors'

import { EmailConfirmationRequiredError, UserNotFoundError } from '../../../domain/errors'
import type { User } from '../../../domain/user.entity'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { UpdateUserUseCase } from '../../../application/use-cases/update-user.use-case'
import { createMembershipPlanCapacity } from '../../fixtures/membership-plan-capacity'

const owner: User = {
  id: 'owner-1',
  tenantId: 'tenant-1',
  name: 'Proprietário',
  email: 'owner@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'OWNER',
  active: true,
  membershipApprovedAt: new Date(),
}

function createDeps(overrides?: {
  findById?: UserRepository['findById']
  findByEmail?: UserRepository['findByEmail']
  update?: UserRepository['update']
}) {
  const userRepository: UserRepository = {
    findManyByEmail: vi.fn(),

    findById: overrides?.findById ?? vi.fn().mockResolvedValue(owner),
    findByEmail: overrides?.findByEmail ?? vi.fn().mockResolvedValue(null),
    findManyByTenant: vi.fn(),
    create: vi.fn(),
    update: overrides?.update ?? vi.fn().mockResolvedValue({ ...owner, name: 'Atualizado' }),
    deactivate: vi.fn(),
    approveMembership: vi.fn(),
  }

  return { userRepository }
}

describe('UpdateUserUseCase', () => {
  it('updates name/email/role when the actor is OWNER and the target exists in the tenant', async () => {
    const deps = createDeps()
    const useCase = new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity())

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'admin-1',
      actorRole: 'OWNER',
      userId: owner.id,
      name: 'Atualizado',
      phone: '(35) 98888-7777',
      creci: '12345',
    })

    expect(result.name).toBe('Atualizado')
    expect(deps.userRepository.update).toHaveBeenCalledWith(owner.id, {
      auditActor: { kind: 'USER', id: 'admin-1' },
      name: 'Atualizado',
      tenantId: 'tenant-1',
      phone: '(35) 98888-7777',
      creci: '12345',
      avatarUrl: undefined,
      role: undefined,
    })
  })

  it('lets an OWNER update their own profile without changing the role', async () => {
    const admin: User = { ...owner, id: 'admin-1', role: 'OWNER' }
    const deps = createDeps({
      findById: vi.fn().mockResolvedValue(admin),
      update: vi.fn().mockResolvedValue({ ...admin, name: 'Admin atualizado' }),
    })
    const useCase = new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity())

    await expect(
      useCase.execute({
        actorId: admin.id,
        actorTenantId: admin.tenantId,
        actorRole: admin.role,
        userId: admin.id,
        name: 'Admin atualizado',
        avatarUrl: `/api/auth/media/avatars/${admin.tenantId}/${admin.id}/avatar.webp`,
      }),
    ).resolves.toMatchObject({ name: 'Admin atualizado' })

    expect(deps.userRepository.update).toHaveBeenCalledWith(admin.id, {
      auditActor: { kind: 'USER', id: 'admin-1' },
      name: 'Admin atualizado',
      tenantId: 'tenant-1',
      phone: undefined,
      creci: undefined,
      avatarUrl: `/api/auth/media/avatars/${admin.tenantId}/${admin.id}/avatar.webp`,
      role: undefined,
    })
  })

  it('throws ForbiddenError when the actor is not OWNER', async () => {
    const deps = createDeps()
    const useCase = new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'agent-1',
        actorRole: 'AGENT',
        userId: owner.id,
        name: 'X',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(deps.userRepository.update).not.toHaveBeenCalled()
  })

  it('throws UserNotFoundError when the target does not exist or belongs to another tenant', async () => {
    const deps = createDeps({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'admin-1',
        actorRole: 'OWNER',
        userId: 'x',
        name: 'X',
      }),
    ).rejects.toThrow(UserNotFoundError)
  })

  it('requires confirmation before changing the e-mail, even for management', async () => {
    const deps = createDeps({
      findByEmail: vi.fn().mockResolvedValue({ ...owner, id: 'outro-id' }),
    })
    const useCase = new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'admin-1',
        actorRole: 'OWNER',
        userId: owner.id,
        email: 'em-uso@ketris.dev',
      }),
    ).rejects.toThrow(EmailConfirmationRequiredError)
    expect(deps.userRepository.update).not.toHaveBeenCalled()
  })

  it('does not check for a duplicate e-mail when the e-mail does not change', async () => {
    const deps = createDeps()
    const useCase = new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity())

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'admin-1',
      actorRole: 'OWNER',
      userId: owner.id,
      email: owner.email,
    })

    expect(deps.userRepository.findByEmail).not.toHaveBeenCalled()
  })
  it('lets a broker update their own phone/CRECI without changing role or e-mail', async () => {
    const agent: User = { ...owner, id: 'agent-1', role: 'AGENT' }
    const deps = createDeps({ findById: vi.fn().mockResolvedValue(agent) })
    await new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity()).execute({
      actorId: agent.id,
      actorTenantId: agent.tenantId,
      actorRole: agent.role,
      userId: agent.id,
      phone: '(35) 98888-7777',
      creci: '12345',
    })
    expect(deps.userRepository.update).toHaveBeenCalledWith(
      agent.id,
      expect.objectContaining({
        tenantId: agent.tenantId,
        phone: '(35) 98888-7777',
        creci: '12345',
      }),
    )
    expect(deps.userRepository.update).not.toHaveBeenCalledWith(
      agent.id,
      expect.objectContaining({ email: expect.anything() }),
    )
  })

  it('rejects a direct change of their own e-mail with a conflict, without saving', async () => {
    const deps = createDeps()
    await expect(
      new UpdateUserUseCase(deps.userRepository, createMembershipPlanCapacity()).execute({
        actorId: owner.id,
        actorTenantId: owner.tenantId,
        actorRole: owner.role,
        userId: owner.id,
        email: 'new@example.com',
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_CONFIRMATION_REQUIRED', status: 409 })
    expect(deps.userRepository.update).not.toHaveBeenCalled()
  })

  it('lets only the owner of a company account change the CNPJ', async () => {
    const company: User = { ...owner, tenantAccountType: 'AGENCY' }
    const own = createDeps({ findById: vi.fn().mockResolvedValue(company) })
    await new UpdateUserUseCase(own.userRepository, createMembershipPlanCapacity()).execute({
      actorTenantId: 'tenant-1',
      actorId: owner.id,
      actorRole: 'OWNER',
      userId: owner.id,
      cnpj: '11222333000181',
    })
    expect(own.userRepository.update).toHaveBeenCalledWith(
      owner.id,
      expect.objectContaining({ cnpj: '11222333000181' }),
    )

    const individual = createDeps({
      findById: vi.fn().mockResolvedValue({ ...owner, tenantAccountType: 'INDIVIDUAL' }),
    })
    await expect(
      new UpdateUserUseCase(individual.userRepository, createMembershipPlanCapacity()).execute({
        actorTenantId: 'tenant-1',
        actorId: owner.id,
        actorRole: 'OWNER',
        userId: owner.id,
        cnpj: '11222333000181',
      }),
    ).rejects.toThrow()

    const other = createDeps({ findById: vi.fn().mockResolvedValue(company) })
    await expect(
      new UpdateUserUseCase(other.userRepository, createMembershipPlanCapacity()).execute({
        actorTenantId: 'tenant-1',
        actorId: 'someone-else',
        actorRole: 'OWNER',
        userId: owner.id,
        cnpj: '11222333000181',
      }),
    ).rejects.toThrow()
    expect(other.userRepository.update).not.toHaveBeenCalled()
  })

  it('does not promote the property owner to broker when the plan is full', async () => {
    const deps = createDeps({
      findById: vi.fn().mockResolvedValue({ ...owner, id: 'user-2', role: 'PROPERTY_OWNER' }),
    })
    const planCapacity = createMembershipPlanCapacity(
      vi.fn().mockRejectedValue(new PlanLimitReachedError('BROKERS')),
    )

    await expect(
      new UpdateUserUseCase(deps.userRepository, planCapacity).execute({
        actorTenantId: 'tenant-1',
        actorId: 'owner-1',
        actorRole: 'OWNER',
        userId: 'user-2',
        role: 'AGENT',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'PLAN_LIMIT_REACHED' })
    expect(planCapacity.assertCanAddBroker).toHaveBeenCalledWith('tenant-1')
    expect(deps.userRepository.update).not.toHaveBeenCalled()
  })

  it('switches the role between broker and management without checking the plan, because the usage does not change', async () => {
    const deps = createDeps({
      findById: vi.fn().mockResolvedValue({ ...owner, id: 'user-2', role: 'AGENT' }),
    })
    const planCapacity = createMembershipPlanCapacity()

    await new UpdateUserUseCase(deps.userRepository, planCapacity).execute({
      actorTenantId: 'tenant-1',
      actorId: 'owner-1',
      actorRole: 'OWNER',
      userId: 'user-2',
      role: 'OWNER',
    })

    expect(planCapacity.assertCanAddBroker).not.toHaveBeenCalled()
    expect(deps.userRepository.update).toHaveBeenCalledOnce()
  })
})
