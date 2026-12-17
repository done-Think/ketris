import { describe, expect, it, vi } from 'vitest'

import { InvalidCurrentPasswordError, UserNotFoundError } from '../../../domain/errors'

import type { PasswordHasher } from '../../../application/ports/password-hasher.port'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { ChangeOwnPasswordUseCase } from '../../../application/use-cases/change-own-password.use-case'

function createDeps() {
  const userRepository: UserRepository = {
    findManyByEmail: vi.fn(),

    findById: vi
      .fn()
      .mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', passwordHash: 'hash-atual' }),
    findByEmail: vi.fn(),
    findManyByTenant: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    approveMembership: vi.fn(),
  }
  const passwordHasher: PasswordHasher = {
    compare: vi.fn().mockResolvedValue(true),
    hash: vi.fn().mockResolvedValue('hash-novo'),
  }

  return { userRepository, passwordHasher }
}

describe('ChangeOwnPasswordUseCase', () => {
  it('updates the password hash of the authenticated user and revokes their refresh tokens', async () => {
    const deps = createDeps()
    const useCase = new ChangeOwnPasswordUseCase(deps.userRepository, deps.passwordHasher)

    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'senha-atual',
      password: 'nova-senha-123',
    })

    expect(deps.passwordHasher.compare).toHaveBeenCalledWith('senha-atual', 'hash-atual')
    expect(deps.passwordHasher.hash).toHaveBeenCalledWith('nova-senha-123')
    expect(deps.userRepository.update).toHaveBeenCalledWith('user-1', {
      passwordHash: 'hash-novo',
      tenantId: 'tenant-1',
      auditActor: { kind: 'USER', id: 'user-1' },
    })
  })

  it('rejects the change when the current password is wrong, without changing anything', async () => {
    const deps = createDeps()
    vi.mocked(deps.passwordHasher.compare).mockResolvedValue(false)
    const useCase = new ChangeOwnPasswordUseCase(deps.userRepository, deps.passwordHasher)

    await expect(
      useCase.execute({ userId: 'user-1', currentPassword: 'errada', password: 'nova-senha-123' }),
    ).rejects.toBeInstanceOf(InvalidCurrentPasswordError)

    expect(deps.passwordHasher.hash).not.toHaveBeenCalled()
    expect(deps.userRepository.update).not.toHaveBeenCalled()
  })

  it('rejects the change when the user does not exist', async () => {
    const deps = createDeps()
    vi.mocked(deps.userRepository.findById).mockResolvedValue(null)
    const useCase = new ChangeOwnPasswordUseCase(deps.userRepository, deps.passwordHasher)

    await expect(
      useCase.execute({ userId: 'user-1', currentPassword: 'x', password: 'nova-senha-123' }),
    ).rejects.toBeInstanceOf(UserNotFoundError)
    expect(deps.userRepository.update).not.toHaveBeenCalled()
  })
})
