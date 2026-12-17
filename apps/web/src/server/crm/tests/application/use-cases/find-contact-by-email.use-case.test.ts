import { describe, expect, it, vi } from 'vitest'

import type { ContactRepository } from '../../../application/ports/contact-repository.port'
import type { OpportunityRepository } from '../../../application/ports/opportunity-repository.port'
import { FindContactByEmailUseCase } from '../../../application/use-cases/find-contact-by-email.use-case'
import type { Contact } from '../../../domain/contact.entity'
import { ContactNotFoundError } from '../../../domain/errors'
import { ForbiddenError } from '@server/shared/errors'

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

const input = {
  actorTenantId: 'tenant-1',
  actorId: 'user-1',
  actorRole: 'OWNER' as const,
  email: 'carlos@exemplo.com',
}

function createUseCase(found: Contact | null, existsForAgent = false) {
  const findByEmail = vi.fn().mockResolvedValue(found)
  const contacts = {
    findByEmail,
    hasLeadForAgent: vi.fn().mockResolvedValue(false),
  } as unknown as ContactRepository
  const opportunities = {
    existsForAgent: vi.fn().mockResolvedValue(existsForAgent),
  } as unknown as OpportunityRepository
  return { useCase: new FindContactByEmailUseCase(contacts, opportunities), findByEmail }
}

describe('FindContactByEmailUseCase', () => {
  it('finds the active contact by email in the actor tenant', async () => {
    const { useCase, findByEmail } = createUseCase(contact)

    await expect(useCase.execute(input)).resolves.toEqual(contact)
    expect(findByEmail).toHaveBeenCalledWith('tenant-1', 'carlos@exemplo.com')
  })

  it('returns null for an archived or missing contact', async () => {
    await expect(
      createUseCase({ ...contact, archivedAt: new Date() }).useCase.execute(input),
    ).resolves.toBeNull()
    await expect(createUseCase(null).useCase.execute(input)).resolves.toBeNull()
  })

  it('keeps the agent to the contacts the agent can see', async () => {
    await expect(
      createUseCase(contact).useCase.execute({ ...input, actorRole: 'AGENT' }),
    ).rejects.toThrow(ContactNotFoundError)
    await expect(
      createUseCase(contact, true).useCase.execute({ ...input, actorRole: 'AGENT' }),
    ).resolves.toEqual(contact)
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)('refuses %s', async (actorRole) => {
    const { useCase, findByEmail } = createUseCase(contact)

    await expect(useCase.execute({ ...input, actorRole })).rejects.toThrow(ForbiddenError)
    expect(findByEmail).not.toHaveBeenCalled()
  })
})
