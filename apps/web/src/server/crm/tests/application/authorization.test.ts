import { describe, expect, it, vi } from 'vitest'

import { assertAgentOwnsContact, assertOpportunityAccess } from '../../application/authorization'
import type { OpportunityRepository } from '../../application/ports/opportunity-repository.port'
import { ContactNotFoundError, OpportunityNotFoundError } from '../../domain/errors'

describe('assertOpportunityAccess', () => {
  it('does not restrict the OWNER', () => {
    expect(() =>
      assertOpportunityAccess({ responsibleId: 'outro' }, 'actor-1', 'OWNER'),
    ).not.toThrow()
  })

  it('allows the AGENT responsible for the opportunity', () => {
    expect(() =>
      assertOpportunityAccess({ responsibleId: 'actor-1' }, 'actor-1', 'AGENT'),
    ).not.toThrow()
  })

  it('blocks the AGENT who is not responsible, even when they own the property', () => {
    expect(() =>
      assertOpportunityAccess({ responsibleId: 'outro-agente' }, 'actor-1', 'AGENT'),
    ).toThrow(OpportunityNotFoundError)
  })

  it('always blocks a RENTER', () => {
    expect(() =>
      assertOpportunityAccess({ responsibleId: 'actor-1' }, 'actor-1', 'RENTER'),
    ).toThrow(OpportunityNotFoundError)
  })
})

describe('assertAgentOwnsContact', () => {
  it('does not restrict the OWNER', async () => {
    const opportunityRepository = { existsForAgent: vi.fn() } as unknown as OpportunityRepository

    await expect(
      assertAgentOwnsContact(opportunityRepository, 't1', 'c1', 'actor-1', 'OWNER'),
    ).resolves.toBeUndefined()
    await expect(
      assertAgentOwnsContact(opportunityRepository, 't1', 'c1', 'actor-1', 'OWNER'),
    ).resolves.toBeUndefined()
    expect(opportunityRepository.existsForAgent).not.toHaveBeenCalled()
  })

  it('allows the AGENT when they have an opportunity linked to the contact', async () => {
    const opportunityRepository = {
      existsForAgent: vi.fn().mockResolvedValue(true),
    } as unknown as OpportunityRepository

    await expect(
      assertAgentOwnsContact(opportunityRepository, 't1', 'c1', 'actor-1', 'AGENT'),
    ).resolves.toBeUndefined()
  })

  it('blocks the AGENT when they have no opportunity linked to the contact', async () => {
    const opportunityRepository = {
      existsForAgent: vi.fn().mockResolvedValue(false),
    } as unknown as OpportunityRepository

    await expect(
      assertAgentOwnsContact(opportunityRepository, 't1', 'c1', 'actor-1', 'AGENT'),
    ).rejects.toThrow(ContactNotFoundError)
  })

  it('always blocks a RENTER, without even looking up the opportunity', async () => {
    const opportunityRepository = { existsForAgent: vi.fn() } as unknown as OpportunityRepository

    await expect(
      assertAgentOwnsContact(opportunityRepository, 't1', 'c1', 'actor-1', 'RENTER'),
    ).rejects.toThrow(ContactNotFoundError)
    expect(opportunityRepository.existsForAgent).not.toHaveBeenCalled()
  })
})
