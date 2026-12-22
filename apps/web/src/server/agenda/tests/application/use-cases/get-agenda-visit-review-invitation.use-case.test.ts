import { describe, expect, it, vi } from 'vitest'

import type { AgendaEventRepository } from '../../../application/ports/agenda-event-repository.port'
import type { AgendaVisitReviewInvitations } from '../../../application/ports/agenda-visit-review-invitations.port'
import { GetAgendaVisitReviewInvitationUseCase } from '../../../application/use-cases/get-agenda-visit-review-invitation.use-case'
import type { AgendaEvent } from '../../../domain/agenda-event.entity'

const visit = {
  id: 'event-1',
  tenantId: 'tenant-1',
  type: 'VISIT',
  internal: false,
} as AgendaEvent

const invitationView = {
  state: 'OPEN' as const,
  maskedEmail: 'l•••@mail.com',
  phone: '(11) 98888-7777',
  token: 'a'.repeat(43),
  expiresAt: new Date('2027-01-10T03:00:00.000Z'),
  createdAt: new Date('2026-12-10T18:00:00.000Z'),
}

function setup(event: AgendaEvent | null = visit) {
  const repository = {
    findByScopeAndId: vi.fn().mockResolvedValue(event),
  } as unknown as AgendaEventRepository
  const reviewInvitations: AgendaVisitReviewInvitations = {
    issue: vi.fn(),
    cancel: vi.fn(),
    find: vi.fn().mockResolvedValue(invitationView),
  }
  const useCase = new GetAgendaVisitReviewInvitationUseCase(repository, reviewInvitations)
  return { useCase, repository, reviewInvitations }
}

const input = { actorTenantId: 'tenant-1', actorUserId: 'agent-1', id: 'event-1' }

describe('GetAgendaVisitReviewInvitationUseCase', () => {
  it('shows the invitation of a visit the agent can see', async () => {
    const { useCase, repository, reviewInvitations } = setup()

    await expect(useCase.execute({ ...input, actorRole: 'AGENT' })).resolves.toBe(invitationView)
    expect(repository.findByScopeAndId).toHaveBeenCalledWith(
      { kind: 'agent', tenantId: 'tenant-1', userId: 'agent-1' },
      'event-1',
    )
    expect(reviewInvitations.find).toHaveBeenCalledWith('tenant-1', 'event-1')
  })

  it('returns 404 for a visit of another tenant or outside the agent scope', async () => {
    const { useCase, reviewInvitations } = setup(null)

    await expect(useCase.execute({ ...input, actorRole: 'OWNER' })).rejects.toMatchObject({
      status: 404,
    })
    expect(reviewInvitations.find).not.toHaveBeenCalled()
  })

  it('does not show the link to the client, the property owner or the renter', async () => {
    const { useCase, repository } = setup()

    await expect(useCase.execute({ ...input, actorRole: 'RENTER' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(useCase.execute({ ...input, actorRole: 'PROPERTY_OWNER' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(repository.findByScopeAndId).not.toHaveBeenCalled()
  })

  it('has no invitation for an internal visit', async () => {
    const { useCase, reviewInvitations } = setup({ ...visit, internal: true } as AgendaEvent)

    await expect(useCase.execute({ ...input, actorRole: 'OWNER' })).resolves.toBeNull()
    expect(reviewInvitations.find).not.toHaveBeenCalled()
  })
})
