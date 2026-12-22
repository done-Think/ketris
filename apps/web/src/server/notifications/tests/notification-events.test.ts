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

describe('NotificationEvents.reviewInvitation', () => {
  const invitation = {
    tenantId: 't1',
    recipientUserId: null as string | null,
    recipientName: 'Lia Souza',
    email: 'lia@mail.com' as string | null,
    brokerName: 'Rafael Lima',
    agencyName: 'Morada Prime',
  }

  function setupInvitation(data: typeof invitation | null) {
    const source = {
      reviewInvitation: vi.fn().mockResolvedValue(data),
    } as unknown as NotificationEventSource
    const service = { notify: vi.fn(), reportFailure: vi.fn() } as unknown as NotificationService
    const events = new NotificationEvents(source, {} as NotificationRepository, service)
    return { events, service }
  }

  it('manda só o e-mail, com as estrelas, para quem não tem conta', async () => {
    const { events, service } = setupInvitation(invitation)

    await events.reviewInvitation('invitation-1', 'tok_en-1')

    expect(service.notify).toHaveBeenCalledWith({
      tenantId: 't1',
      kind: 'REVIEW_INVITATION',
      recipientIds: [],
      externalRecipients: [{ name: 'Lia Souza', email: 'lia@mail.com' }],
      params: { broker: 'Rafael Lima', agency: 'Morada Prime' },
      href: '/visit-review/tok_en-1',
      actorId: null,
      ratingInvite: true,
    })
  })

  it('avisa no sino e por e-mail quem já tem conta', async () => {
    const { events, service } = setupInvitation({ ...invitation, recipientUserId: 'renter-1' })

    await events.reviewInvitation('invitation-1', 'tok_en-1')

    expect(service.notify).toHaveBeenCalledWith(
      expect.objectContaining({ recipientIds: ['renter-1'], externalRecipients: [] }),
    )
  })

  it('não manda nada sem e-mail ou quando o convite sumiu', async () => {
    const withoutEmail = setupInvitation({ ...invitation, email: null })
    const missing = setupInvitation(null)

    await withoutEmail.events.reviewInvitation('invitation-1', 'tok_en-1')
    await missing.events.reviewInvitation('invitation-1', 'tok_en-1')

    expect(withoutEmail.service.notify).not.toHaveBeenCalled()
    expect(missing.service.notify).not.toHaveBeenCalled()
  })
})

describe('NotificationEvents.contractReviewOpen', () => {
  function setupContract(data: unknown) {
    const source = {
      contract: vi.fn().mockResolvedValue(data),
    } as unknown as NotificationEventSource
    const service = { notify: vi.fn(), reportFailure: vi.fn() } as unknown as NotificationService
    const events = new NotificationEvents(source, {} as NotificationRepository, service)
    return { events, service }
  }

  const notice = {
    contractId: 'contract/1',
    userId: 'renter-1',
    userTenantId: 'renter-home',
    moment: 'CLOSING' as const,
  }

  it('avisa só a pessoa do convite, no tenant dela, com a imobiliária, o imóvel e o momento', async () => {
    const { events, service } = setupContract({
      tenantId: 't1',
      agencyName: 'Morada Prime',
      propertyId: 'p1',
      propertyTitle: 'Studio em Pinheiros',
      responsibleId: 'agent-1',
      ownerId: null,
      partyUserIds: ['renter-1', 'renter-2'],
    })

    await events.contractReviewOpen(notice)

    expect(service.notify).toHaveBeenCalledWith({
      tenantId: 'renter-home',
      kind: 'CONTRACT_REVIEW_OPEN',
      recipientIds: ['renter-1'],
      params: { agency: 'Morada Prime', property: 'Studio em Pinheiros', moment: 'closing' },
      href: '/dashboard/contracts/contract%2F1',
      actorId: null,
    })
  })

  it('não avisa quando o contrato sumiu', async () => {
    const { events, service } = setupContract(null)

    await events.contractReviewOpen({ ...notice, moment: 'PERIODIC' })

    expect(service.notify).not.toHaveBeenCalled()
  })
})
