import { describe, expect, it, vi } from 'vitest'

import { MaintenanceReviewSource } from '../../application/maintenance-review-source'
import { renter, repository, ticket } from '../fixtures/maintenance-ticket'

const reviewer = { userId: 'renter', role: 'RENTER' as const, tenantId: 'tenant-1' }
const completed = {
  status: 'RESOLVED' as const,
  resolvedAt: new Date('2026-12-01T13:00:00.000Z'),
  provider: { id: 'provider-1', name: 'Hidro Fácil' },
}

describe('MaintenanceReviewSource', () => {
  it('busca o chamado com o acesso de quem avalia e devolve a participação dele', async () => {
    const repo = repository(completed)
    const source = new MaintenanceReviewSource(repo)

    await expect(source.findParticipation(ticket.id, reviewer)).resolves.toEqual({
      tenantId: 'tenant-1',
      subject: { type: 'MAINTENANCE_PROVIDER', id: 'provider-1' },
      criteria: ['SERVICE', 'RESOLUTION'],
      completedAt: completed.resolvedAt,
    })
    expect(source.type).toBe('MAINTENANCE_TICKET')
    expect(repo.findById).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: renter.actorId,
        actorRole: 'RENTER',
        actorTenantId: 'tenant-1',
      }),
      ticket.id,
    )
  })

  it('trata como inexistente o chamado que não existe', async () => {
    const repo = repository({}, { findById: vi.fn().mockResolvedValue(null) })

    await expect(
      new MaintenanceReviewSource(repo).findParticipation('missing', reviewer),
    ).resolves.toBeNull()
  })

  it('trata como inexistente o chamado de outro imóvel', async () => {
    const repo = repository({ ...completed, access: { ...ticket.access, renterIds: ['other'] } })

    await expect(
      new MaintenanceReviewSource(repo).findParticipation(ticket.id, reviewer),
    ).resolves.toBeNull()
  })
})
