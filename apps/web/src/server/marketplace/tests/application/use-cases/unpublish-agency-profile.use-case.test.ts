import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import { AgencyProfileNotFoundError } from '../../../domain/errors'
import type { AgencyProfile } from '../../../types/agency-profile'
import type { AgencyProfileRepository } from '../../../application/ports/agency-profile-repository.port'
import { UnpublishAgencyProfileUseCase } from '../../../application/use-cases/unpublish-agency-profile.use-case'

function createDeps(setStatusResult: AgencyProfile | null) {
  const agencyProfileRepository: AgencyProfileRepository = {
    findForEditor: vi.fn().mockResolvedValue(null),
    findPublishedById: vi.fn(),
    findPublishedBySlug: vi.fn(),
    listPublished: vi.fn(),
    listPublishedKeys: vi.fn().mockResolvedValue([]),
    findPublishedByIds: vi.fn().mockResolvedValue([]),
    findByTenantId: vi.fn(),
    save: vi.fn(),
    setStatus: vi.fn().mockResolvedValue(setStatusResult),
  }

  return { agencyProfileRepository }
}

describe('UnpublishAgencyProfileUseCase', () => {
  it('despublica o perfil do próprio tenant', async () => {
    const deps = createDeps({ status: 'DRAFT' } as AgencyProfile)
    const useCase = new UnpublishAgencyProfileUseCase(deps.agencyProfileRepository)

    await useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'OWNER', actorId: 'owner-1' })

    expect(deps.agencyProfileRepository.setStatus).toHaveBeenCalledWith(
      'tenant-1',
      'DRAFT',
      null,
      'owner-1',
    )
  })

  it('lança AgencyProfileNotFoundError quando o perfil não existe', async () => {
    const deps = createDeps(null)
    const useCase = new UnpublishAgencyProfileUseCase(deps.agencyProfileRepository)

    await expect(
      useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'OWNER', actorId: 'owner-1' }),
    ).rejects.toThrow(AgencyProfileNotFoundError)
  })

  it('lança ForbiddenError quando o ator não é OWNER', async () => {
    const deps = createDeps({ status: 'DRAFT' } as AgencyProfile)
    const useCase = new UnpublishAgencyProfileUseCase(deps.agencyProfileRepository)

    await expect(
      useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'AGENT' }),
    ).rejects.toThrow(ForbiddenError)
  })
})
