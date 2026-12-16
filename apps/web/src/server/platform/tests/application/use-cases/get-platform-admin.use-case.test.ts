import { describe, expect, it, vi } from 'vitest'

import { PlatformAdminNotFoundError } from '../../../domain/errors'
import type { PlatformAdmin } from '../../../types/platform-admin'
import type { PlatformAdminRepository } from '../../../application/ports/platform-admin-repository.port'
import { GetPlatformAdminUseCase } from '../../../application/use-cases/get-platform-admin.use-case'

const admin: PlatformAdmin = {
  id: 'platform-admin-1',
  name: 'Dono Ketris',
  email: 'dono@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'ADMIN',
  active: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  lastAccessAt: null,
}

function createRepository(findById?: PlatformAdminRepository['findById']): PlatformAdminRepository {
  return {
    findById: findById ?? vi.fn().mockResolvedValue(admin),
    findByEmail: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    recordAccess: vi.fn(),
  }
}

describe('GetPlatformAdminUseCase', () => {
  it('returns the platform admin without senhaHash', async () => {
    const useCase = new GetPlatformAdminUseCase(createRepository())

    const result = await useCase.execute({ platformAdminId: admin.id })

    expect(result).not.toHaveProperty('passwordHash')
    expect(result.id).toBe(admin.id)
  })

  it('throws PlatformAdminNotFoundError when it does not exist', async () => {
    const useCase = new GetPlatformAdminUseCase(createRepository(vi.fn().mockResolvedValue(null)))

    await expect(useCase.execute({ platformAdminId: 'inexistente' })).rejects.toThrow(
      PlatformAdminNotFoundError,
    )
  })
})
