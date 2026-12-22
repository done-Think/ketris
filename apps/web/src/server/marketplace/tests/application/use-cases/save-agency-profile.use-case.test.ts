import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import type { AgencyProfile } from '../../../types/agency-profile'
import type { AgencyProfileRepository } from '../../../application/ports/agency-profile-repository.port'
import { SaveAgencyProfileUseCase } from '../../../application/use-cases/save-agency-profile.use-case'

const draft = {
  displayName: 'Imobiliária Horizonte',
  headline: null,
  summary: null,
  legalCreci: null,
  headquarters: null,
  address: null,
  phone: null,
  email: null,
  coverage: [],
  segments: [],
  yearsInMarket: null,
  backgroundColor: null,
  primaryColor: '#123456',
  secondaryColor: '#654321',
  logoUrl: null,
  bannerUrl: null,
  team: [{ userId: 'usuario-1', order: 0 }],
}

function createDeps() {
  const agencyProfileRepository: AgencyProfileRepository = {
    findForEditor: vi.fn().mockResolvedValue(null),
    findPublishedById: vi.fn(),
    findPublishedBySlug: vi.fn(),
    listPublished: vi.fn(),
    listPublishedKeys: vi.fn().mockResolvedValue([]),
    findPublishedByIds: vi.fn().mockResolvedValue([]),
    findByTenantId: vi.fn(),
    save: vi.fn().mockResolvedValue({} as AgencyProfile),
    setStatus: vi.fn(),
  }

  return { agencyProfileRepository }
}

describe('SaveAgencyProfileUseCase', () => {
  it('salva o perfil do próprio tenant quando o ator é OWNER', async () => {
    const deps = createDeps()
    const useCase = new SaveAgencyProfileUseCase(deps.agencyProfileRepository)

    await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      actorId: 'owner-1',
      ...draft,
    })

    expect(deps.agencyProfileRepository.save).toHaveBeenCalledWith('tenant-1', draft, 'owner-1')
  })

  it('lança ForbiddenError quando o ator é AGENT', async () => {
    const deps = createDeps()
    const useCase = new SaveAgencyProfileUseCase(deps.agencyProfileRepository)

    await expect(
      useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'AGENT', ...draft }),
    ).rejects.toThrow(ForbiddenError)
    expect(deps.agencyProfileRepository.save).not.toHaveBeenCalled()
  })
})
