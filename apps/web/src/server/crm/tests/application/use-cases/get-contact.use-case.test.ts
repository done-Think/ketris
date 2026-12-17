import { describe, expect, it, vi } from 'vitest'

import type { ContactRepository } from '../../../application/ports/contact-repository.port'
import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { GetContactUseCase } from '../../../application/use-cases/get-contact.use-case'
import type { Contact } from '../../../domain/contact.entity'
import { ContactNotFoundError } from '../../../domain/errors'

const contact: Contact = {
  id: 'contato-1',
  tenantId: 'tenant-1',
  name: 'Carlos',
  email: 'carlos@exemplo.com',
  phone: null,
  type: 'OWNER',
  avatarUrl: null,
  notes: null,
  lastInteraction: null,
  archivedAt: null,
  createdAt: new Date('2026-08-10T00:00:00.000Z'),
  updatedAt: new Date('2026-08-10T00:00:00.000Z'),
}

function createOpportunityRepository(existsForAgent?: OpportunityRepository['existsForAgent']) {
  return {
    existsForAgent: existsForAgent ?? vi.fn().mockResolvedValue(true),
  } as unknown as OpportunityRepository
}

describe('GetContactUseCase', () => {
  it('returns the contact when it belongs to the actor tenant (OWNER)', async () => {
    const findById = vi.fn().mockResolvedValue(contact)
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
    } as unknown as ContactRepository
    const useCase = new GetContactUseCase(repository, createOpportunityRepository())

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'OWNER',
      contactId: 'contato-1',
    })

    expect(result).toEqual(contact)
  })

  it('throws ContactNotFoundError (opaque) when it belongs to another tenant', async () => {
    const findById = vi.fn().mockResolvedValue({ ...contact, tenantId: 'tenant-2' })
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
    } as unknown as ContactRepository
    const useCase = new GetContactUseCase(repository, createOpportunityRepository())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'OWNER',
        contactId: 'contato-1',
      }),
    ).rejects.toThrow(ContactNotFoundError)
  })

  it('an AGENT with an accessible opportunity on the contact can see it', async () => {
    const findById = vi.fn().mockResolvedValue(contact)
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
    } as unknown as ContactRepository
    const existsForAgent = vi.fn().mockResolvedValue(true)
    const useCase = new GetContactUseCase(repository, createOpportunityRepository(existsForAgent))

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'agent-1',
      actorRole: 'AGENT',
      contactId: 'contato-1',
    })

    expect(existsForAgent).toHaveBeenCalledWith('tenant-1', 'contato-1', 'agent-1')
    expect(result).toEqual(contact)
  })

  it('an AGENT without any accessible opportunity on the contact gets an opaque 404', async () => {
    const findById = vi.fn().mockResolvedValue(contact)
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
    } as unknown as ContactRepository
    const useCase = new GetContactUseCase(
      repository,
      createOpportunityRepository(vi.fn().mockResolvedValue(false)),
    )

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'agent-1',
        actorRole: 'AGENT',
        contactId: 'contato-1',
      }),
    ).rejects.toThrow(ContactNotFoundError)
  })
})
