import { describe, expect, it, vi } from 'vitest'

import type { ContactRepository } from '../../../application/ports/contact-repository.port'
import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { ArchiveContactUseCase } from '../../../application/use-cases/archive-contact.use-case'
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

describe('ArchiveContactUseCase', () => {
  it('archives the contact of the actor tenant', async () => {
    const findById = vi.fn().mockResolvedValue(contact)
    const archive = vi.fn().mockResolvedValue({ ...contact, archivedAt: new Date() })
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
      archive,
    } as unknown as ContactRepository
    const useCase = new ArchiveContactUseCase(repository, createOpportunityRepository())

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorId: 'user-1',
      actorRole: 'OWNER',
      contactId: 'contato-1',
    })

    expect(archive).toHaveBeenCalledWith('contato-1')
    expect(result.archivedAt).not.toBeNull()
  })

  it('throws ContactNotFoundError and does not archive when it belongs to another tenant', async () => {
    const findById = vi.fn().mockResolvedValue({ ...contact, tenantId: 'tenant-2' })
    const archive = vi.fn()
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
      archive,
    } as unknown as ContactRepository
    const useCase = new ArchiveContactUseCase(repository, createOpportunityRepository())

    await expect(
      useCase.execute({
        actorTenantId: 'tenant-1',
        actorId: 'user-1',
        actorRole: 'OWNER',
        contactId: 'contato-1',
      }),
    ).rejects.toThrow(ContactNotFoundError)
    expect(archive).not.toHaveBeenCalled()
  })

  it('an AGENT without any accessible opportunity on the contact gets an opaque 404 and does not archive', async () => {
    const findById = vi.fn().mockResolvedValue(contact)
    const archive = vi.fn()
    const repository = {
      hasLeadForAgent: vi.fn().mockResolvedValue(false),
      findById,
      archive,
    } as unknown as ContactRepository
    const useCase = new ArchiveContactUseCase(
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
    expect(archive).not.toHaveBeenCalled()
  })
})
