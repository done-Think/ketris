import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import { BrokerProfileNotFoundError } from '../../../domain/errors'
import type { BrokerProfile } from '../../../types/broker-profile'
import type { BrokerProfileRepository } from '../../../application/ports/broker-profile-repository.port'
import { UnpublishBrokerProfileUseCase } from '../../../application/use-cases/unpublish-broker-profile.use-case'

function createDeps(setStatusResult: BrokerProfile | null) {
  const brokerProfileRepository: BrokerProfileRepository = {
    findPublishedById: vi.fn(),
    listPublished: vi.fn(),
    listPublishedKeys: vi.fn().mockResolvedValue([]),
    findPublishedByIds: vi.fn().mockResolvedValue([]),
    findByUserId: vi.fn(),
    save: vi.fn(),
    setStatus: vi.fn().mockResolvedValue(setStatusResult),
  }

  return { brokerProfileRepository }
}

describe('UnpublishBrokerProfileUseCase', () => {
  it('despublica o perfil do próprio ator', async () => {
    const deps = createDeps({ status: 'DRAFT' } as BrokerProfile)
    const useCase = new UnpublishBrokerProfileUseCase(deps.brokerProfileRepository)

    await useCase.execute({ actorId: 'usuario-1', actorRole: 'AGENT' })

    expect(deps.brokerProfileRepository.setStatus).toHaveBeenCalledWith('usuario-1', 'DRAFT', null)
  })

  it('lança BrokerProfileNotFoundError quando o perfil não existe', async () => {
    const deps = createDeps(null)
    const useCase = new UnpublishBrokerProfileUseCase(deps.brokerProfileRepository)

    await expect(useCase.execute({ actorId: 'usuario-1', actorRole: 'AGENT' })).rejects.toThrow(
      BrokerProfileNotFoundError,
    )
  })

  it('lança ForbiddenError quando o ator não é AGENT', async () => {
    const deps = createDeps({ status: 'DRAFT' } as BrokerProfile)
    const useCase = new UnpublishBrokerProfileUseCase(deps.brokerProfileRepository)

    await expect(useCase.execute({ actorId: 'usuario-1', actorRole: 'RENTER' })).rejects.toThrow(
      ForbiddenError,
    )
  })
})
