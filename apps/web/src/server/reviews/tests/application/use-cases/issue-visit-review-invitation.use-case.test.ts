import { describe, expect, it, vi } from 'vitest'

import { IssueVisitReviewInvitationUseCase } from '../../../application/use-cases/issue-visit-review-invitation.use-case'
import {
  createInvitationNotifier,
  createInvitationRepository,
  createInvitationTokens,
  invitationRequest,
  issuedAt,
  storedInvitation,
} from '../../fixtures/review-invitation'

function setup({ repository = createInvitationRepository(), at = issuedAt } = {}) {
  const tokens = createInvitationTokens()
  const notifier = createInvitationNotifier()
  const useCase = new IssueVisitReviewInvitationUseCase(
    repository,
    tokens,
    notifier,
    () => 'invitation-new',
    () => at,
  )
  return { useCase, repository, tokens, notifier }
}

describe('IssueVisitReviewInvitationUseCase', () => {
  it('cria o convite com o contato normalizado e avisa por e-mail', async () => {
    const { useCase, repository, notifier } = setup()

    const invitation = await useCase.execute(invitationRequest())

    expect(repository.hasRecentForContact).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      brokerId: 'broker-1',
      contactKey: 'email:lia@mail.com',
      since: new Date('2026-11-10T18:00:00.000Z'),
    })
    expect(repository.create).toHaveBeenCalledWith({
      id: 'invitation-new',
      tenantId: 'tenant-1',
      visitId: 'visit-1',
      brokerId: 'broker-1',
      recipientUserId: null,
      recipientName: 'Lia Souza',
      email: 'lia@mail.com',
      phone: '(11) 98888-7777',
      contactKey: 'email:lia@mail.com',
      propertyLabel: 'Apto 12 - Rua das Flores',
      tokenHash: 'hash-invitation-new',
      visitAt: invitationRequest().visitAt,
      expiresAt: new Date('2027-01-10T03:00:00.000Z'),
      createdById: 'agent-1',
    })
    expect(notifier.invited).toHaveBeenCalledWith('invitation-new', 'token-invitation-new')
    expect(invitation?.id).toBe('invitation-new')
  })

  it('liga o convite à conta de cliente que já existe com o mesmo e-mail', async () => {
    const repository = createInvitationRepository({
      findAccountByEmail: vi.fn().mockResolvedValue({ id: 'renter-1', role: 'RENTER' }),
    })
    const { useCase } = setup({ repository })

    await useCase.execute(invitationRequest())

    expect(repository.findAccountByEmail).toHaveBeenCalledWith('tenant-1', 'lia@mail.com')
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ recipientUserId: 'renter-1' }),
    )
  })

  it('sem e-mail cria o convite pelo telefone e não manda e-mail', async () => {
    const { useCase, repository, notifier } = setup()

    await useCase.execute(invitationRequest({ email: '  ' }))

    expect(repository.findAccountByEmail).not.toHaveBeenCalled()
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: null, contactKey: 'phone:11988887777' }),
    )
    expect(notifier.invited).not.toHaveBeenCalled()
  })

  it('não convida sem nenhum contato', async () => {
    const { useCase, repository } = setup()

    await expect(useCase.execute(invitationRequest({ email: null, phone: '' }))).resolves.toBeNull()
    expect(repository.create).not.toHaveBeenCalled()
  })

  it('não convida gente da equipe da imobiliária', async () => {
    const repository = createInvitationRepository({
      findAccountByEmail: vi.fn().mockResolvedValue({ id: 'agent-2', role: 'AGENT' }),
    })
    const { useCase } = setup({ repository })

    await expect(useCase.execute(invitationRequest())).resolves.toBeNull()
    expect(repository.create).not.toHaveBeenCalled()
  })

  it('não convida de novo o mesmo contato para o mesmo corretor dentro de 30 dias', async () => {
    const repository = createInvitationRepository({
      hasRecentForContact: vi.fn().mockResolvedValue(true),
    })
    const { useCase, notifier } = setup({ repository })

    await expect(useCase.execute(invitationRequest())).resolves.toBeNull()
    expect(repository.create).not.toHaveBeenCalled()
    expect(notifier.invited).not.toHaveBeenCalled()
  })

  it('convida até o último instante do 30º dia da visita e para depois', async () => {
    const deadline = new Date('2027-01-10T03:00:00.000Z')

    const onTime = setup({ at: new Date(deadline.getTime() - 1) })
    await expect(onTime.useCase.execute(invitationRequest())).resolves.not.toBeNull()

    const late = setup({ at: deadline })
    await expect(late.useCase.execute(invitationRequest())).resolves.toBeNull()
    expect(late.repository.create).not.toHaveBeenCalled()
  })

  it('devolve o convite que já existe para a visita, sem criar outro', async () => {
    const existing = storedInvitation()
    const repository = createInvitationRepository({
      findByVisit: vi.fn().mockResolvedValue(existing),
    })
    const { useCase, notifier } = setup({ repository })

    await expect(useCase.execute(invitationRequest())).resolves.toBe(existing)
    expect(repository.create).not.toHaveBeenCalled()
    expect(repository.restore).not.toHaveBeenCalled()
    expect(notifier.invited).not.toHaveBeenCalled()
  })

  it('reabre o convite cancelado quando a visita volta a ser realizada', async () => {
    const reopened = storedInvitation()
    const repository = createInvitationRepository({
      findByVisit: vi
        .fn()
        .mockResolvedValueOnce(storedInvitation({ canceledAt: issuedAt }))
        .mockResolvedValueOnce(reopened),
    })
    const { useCase, notifier } = setup({ repository })

    await expect(useCase.execute(invitationRequest())).resolves.toBe(reopened)
    expect(repository.restore).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      visitId: 'visit-1',
      actorUserId: 'agent-1',
    })
    expect(notifier.invited).not.toHaveBeenCalled()
  })

  it('não avisa de novo quando outro pedido criou o convite ao mesmo tempo', async () => {
    const repository = createInvitationRepository({
      create: vi.fn().mockResolvedValue(storedInvitation({ id: 'invitation-other' })),
    })
    const { useCase, notifier } = setup({ repository })

    await expect(useCase.execute(invitationRequest())).resolves.toMatchObject({
      id: 'invitation-other',
    })
    expect(notifier.invited).not.toHaveBeenCalled()
  })
})
