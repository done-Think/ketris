import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import type { BrokerProfile } from '../../../types/broker-profile'
import type { BrokerProfileRepository } from '../../../application/ports/broker-profile-repository.port'
import { SaveBrokerProfileUseCase } from '../../../application/use-cases/save-broker-profile.use-case'

const draft = {
  displayName: 'Marina Costa',
  headline: null,
  summary: null,
  creci: null,
  phone: null,
  region: null,
  coverage: [],
  segments: [],
  availability: null,
  primaryColor: null,
  secondaryColor: null,
  backgroundColor: null,
  avatarUrl: null,
  bannerUrl: null,
}

function createDeps() {
  const brokerProfileRepository: BrokerProfileRepository = {
    findPublishedById: vi.fn(),
    listPublished: vi.fn(),
    listPublishedKeys: vi.fn().mockResolvedValue([]),
    findPublishedByIds: vi.fn().mockResolvedValue([]),
    findByUserId: vi.fn(),
    save: vi.fn().mockResolvedValue({} as BrokerProfile),
    setStatus: vi.fn(),
  }

  return { brokerProfileRepository }
}

describe('SaveBrokerProfileUseCase', () => {
  it('salva o perfil do próprio ator quando ele é AGENT', async () => {
    const deps = createDeps()
    const useCase = new SaveBrokerProfileUseCase(deps.brokerProfileRepository)

    await useCase.execute({ actorId: 'usuario-1', actorRole: 'AGENT', ...draft })

    expect(deps.brokerProfileRepository.save).toHaveBeenCalledWith('usuario-1', draft)
  })

  it('lança ForbiddenError quando o ator não é AGENT', async () => {
    const deps = createDeps()
    const useCase = new SaveBrokerProfileUseCase(deps.brokerProfileRepository)

    await expect(
      useCase.execute({ actorId: 'usuario-1', actorRole: 'OWNER', ...draft }),
    ).rejects.toThrow(ForbiddenError)
    expect(deps.brokerProfileRepository.save).not.toHaveBeenCalled()
  })
})
