import { describe, expect, it, vi } from 'vitest'

import { NotificationEvents } from '../application/notification-events'
import type { NotificationService } from '../application/notification-service'
import type { NotificationEventSource } from '../application/ports/notification-event-source.port'
import type { NotificationRepository } from '../application/ports/notification-repository.port'

function setup(provider: { tenantId: string; providerName: string } | null) {
  const source = {
    maintenanceProvider: vi.fn().mockResolvedValue(provider),
  } as unknown as NotificationEventSource
  const repository = {
    findOwnerIds: vi.fn().mockResolvedValue(['owner-1', 'owner-2']),
  } as unknown as NotificationRepository
  const service = { notify: vi.fn(), reportFailure: vi.fn() } as unknown as NotificationService
  return { events: new NotificationEvents(source, repository, service), repository, service }
}

describe('NotificationEvents.maintenanceProviderLowRatings', () => {
  it('avisa só a gestão da imobiliária do prestador, com o nome e a quantidade de notas baixas', async () => {
    const { events, repository, service } = setup({ tenantId: 't1', providerName: 'Hidro Fácil' })

    await events.maintenanceProviderLowRatings('provider-1', 2)

    expect(repository.findOwnerIds).toHaveBeenCalledWith('t1')
    expect(service.notify).toHaveBeenCalledWith({
      tenantId: 't1',
      kind: 'MAINTENANCE_PROVIDER_LOW_RATINGS',
      recipientIds: ['owner-1', 'owner-2'],
      params: { provider: 'Hidro Fácil', count: '2' },
      href: '/dashboard/maintenance',
      actorId: null,
    })
  })

  it('não avisa ninguém quando o prestador não existe mais', async () => {
    const { events, service } = setup(null)

    await events.maintenanceProviderLowRatings('missing', 2)

    expect(service.notify).not.toHaveBeenCalled()
  })
})
