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

describe('NotificationEvents review moderation notices', () => {
  const review = {
    tenantId: 't1',
    subjectType: 'AGENCY' as 'AGENCY' | 'BROKER' | 'MAINTENANCE_PROVIDER',
    subjectBrokerId: null as string | null,
    subjectName: 'Morada Prime',
    reviewerType: 'VISITOR' as string | null,
    sourceContractId: null as string | null,
    authorUserId: null as string | null,
    authorTenantId: null as string | null,
    invitationRecipientName: 'Lia Souza' as string | null,
    invitationEmail: 'lia@mail.com' as string | null,
    disputeRequestedById: null as string | null,
  }

  function setupReview(data: typeof review | null) {
    const source = { review: vi.fn().mockResolvedValue(data) } as unknown as NotificationEventSource
    const repository = {
      findOwnerIds: vi.fn().mockResolvedValue(['owner-1', 'owner-2']),
    } as unknown as NotificationRepository
    const service = { notify: vi.fn(), reportFailure: vi.fn() } as unknown as NotificationService
    return { events: new NotificationEvents(source, repository, service), repository, service }
  }

  it('warns the agency managers about a new agency review', async () => {
    const { events, repository, service } = setupReview(review)

    await events.reviewReceived({ reviewId: 'review-1', score: 4.5 })

    expect(repository.findOwnerIds).toHaveBeenCalledWith('t1')
    expect(service.notify).toHaveBeenCalledWith({
      tenantId: 't1',
      kind: 'REVIEW_RECEIVED',
      recipientIds: ['owner-1', 'owner-2'],
      params: { score: '4.5', reviewerType: 'visitor', subject: 'agency' },
      href: '/dashboard/public-profile/agency',
      actorId: null,
    })
  })

  it('warns only the broker about a broker review', async () => {
    const { events, repository, service } = setupReview({
      ...review,
      subjectType: 'BROKER',
      subjectBrokerId: 'broker-1',
      reviewerType: null,
    })

    await events.reviewReceived({ reviewId: 'review-1', score: 5 })

    expect(repository.findOwnerIds).not.toHaveBeenCalled()
    expect(service.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientIds: ['broker-1'],
        params: { score: '5', reviewerType: 'other', subject: 'broker' },
        href: '/dashboard/public-profile',
      }),
    )
  })

  it('never warns about maintenance reviews or reviews that are gone', async () => {
    const maintenance = setupReview({ ...review, subjectType: 'MAINTENANCE_PROVIDER' })
    const gone = setupReview(null)

    await maintenance.events.reviewReceived({ reviewId: 'review-1', score: 3 })
    await gone.events.reviewReceived({ reviewId: 'review-1', score: 3 })

    expect(maintenance.service.notify).not.toHaveBeenCalled()
    expect(gone.service.notify).not.toHaveBeenCalled()
  })

  it('tells who asked for the removal what was decided', async () => {
    const { events, service } = setupReview({ ...review, disputeRequestedById: 'owner-1' })

    await events.reviewDisputeDecided({ reviewId: 'review-1', outcome: 'ACCEPTED' })

    expect(service.notify).toHaveBeenCalledWith({
      tenantId: 't1',
      kind: 'REVIEW_DISPUTE_DECIDED',
      recipientIds: ['owner-1'],
      params: { outcome: 'accepted', subject: 'agency' },
      href: '/dashboard/public-profile/agency?reviews=disputed',
      actorId: null,
    })
  })

  it('opens the disputed reviews of the panel where the person who asked sees the review', async () => {
    const brokerReview = { ...review, subjectType: 'BROKER' as const, subjectBrokerId: 'broker-1' }
    const byBroker = setupReview({ ...brokerReview, disputeRequestedById: 'broker-1' })
    const byOwner = setupReview({ ...brokerReview, disputeRequestedById: 'owner-1' })

    await byBroker.events.reviewDisputeDecided({ reviewId: 'review-1', outcome: 'REJECTED' })
    await byOwner.events.reviewDisputeDecided({ reviewId: 'review-1', outcome: 'REJECTED' })

    expect(byBroker.service.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientIds: ['broker-1'],
        href: '/dashboard/public-profile?reviews=disputed',
      }),
    )
    expect(byOwner.service.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientIds: ['owner-1'],
        href: '/dashboard/public-profile/agency?reviews=disputed',
      }),
    )
  })

  it('emails the visitor without an account about the moderation outcome', async () => {
    const { events, service } = setupReview(review)

    await events.reviewModerated({ reviewId: 'review-1', outcome: 'removed' })

    expect(service.notify).toHaveBeenCalledWith({
      tenantId: 't1',
      kind: 'REVIEW_MODERATED',
      recipientIds: [],
      externalRecipients: [{ name: 'Lia Souza', email: 'lia@mail.com' }],
      params: { outcome: 'removed', subject: 'agency', target: 'Morada Prime' },
      href: null,
      actorId: null,
    })
  })

  it('warns the tenant account of a renter in its own tenant, with the contract link', async () => {
    const { events, service } = setupReview({
      ...review,
      authorUserId: 'renter-1',
      authorTenantId: 'system-renters',
      sourceContractId: 'contract-1',
      invitationEmail: null,
    })

    await events.reviewModerated({ reviewId: 'review-1', outcome: 'commentHidden' })

    expect(service.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'system-renters',
        recipientIds: ['renter-1'],
        externalRecipients: [],
        href: '/dashboard/contracts/contract-1',
      }),
    )
  })
})
