import { describe, expect, it } from 'vitest'

import {
  canEditInvitationReviews,
  contactCooldownStart,
  invitationContactKey,
  invitationEditDeadline,
  invitationExpiry,
  invitationState,
  isSelfInvitation,
  isVisitTooOldToInvite,
  maskEmail,
  normalizeInvitationEmail,
} from '../../domain/review-invitation-policy'
import {
  issuedAt,
  reviewedInvitation,
  storedInvitation,
  visitAt,
} from '../fixtures/review-invitation'

const lastInstant = (deadline: Date) => new Date(deadline.getTime() - 1)

describe('normalizeInvitationEmail', () => {
  it('guarda o e-mail sem espaços e em minúsculas, e trata vazio como sem e-mail', () => {
    expect(normalizeInvitationEmail('  Lia@Mail.COM ')).toBe('lia@mail.com')
    expect(normalizeInvitationEmail('   ')).toBeNull()
    expect(normalizeInvitationEmail(null)).toBeNull()
  })
})

describe('invitationContactKey', () => {
  it('usa o e-mail quando existe e, sem ele, só os dígitos do telefone', () => {
    expect(invitationContactKey('lia@mail.com', '(11) 98888-7777')).toBe('email:lia@mail.com')
    expect(invitationContactKey(null, '(11) 98888-7777')).toBe('phone:11988887777')
  })

  it('não convida quem não deixou nenhum contato', () => {
    expect(invitationContactKey(null, ' - ')).toBeNull()
  })
})

describe('isVisitTooOldToInvite', () => {
  it('convida até o último instante do 30º dia da visita em São Paulo', () => {
    const deadline = new Date('2027-01-10T03:00:00.000Z')

    expect(isVisitTooOldToInvite(visitAt, lastInstant(deadline))).toBe(false)
    expect(isVisitTooOldToInvite(visitAt, deadline)).toBe(true)
  })
})

describe('invitationExpiry', () => {
  it('vale 30 dias contados do dia do convite em São Paulo', () => {
    expect(invitationExpiry(issuedAt)).toEqual(new Date('2027-01-10T03:00:00.000Z'))
  })
})

describe('contactCooldownStart', () => {
  it('olha os convites dos últimos 30 dias', () => {
    expect(contactCooldownStart(issuedAt)).toEqual(new Date('2026-11-10T18:00:00.000Z'))
  })
})

describe('isSelfInvitation', () => {
  it('não convida gente da equipe da imobiliária', () => {
    expect(isSelfInvitation({ id: 'u-1', role: 'AGENT' })).toBe(true)
    expect(isSelfInvitation({ id: 'u-1', role: 'OWNER' })).toBe(true)
    expect(isSelfInvitation({ id: 'u-1', role: 'RENTER' })).toBe(false)
    expect(isSelfInvitation(null)).toBe(false)
  })
})

describe('invitationState', () => {
  it('fica aberto até o último instante do prazo e fecha depois', () => {
    const invitation = storedInvitation()

    expect(invitationState(invitation, lastInstant(invitation.expiresAt))).toBe('OPEN')
    expect(invitationState(invitation, invitation.expiresAt)).toBe('CLOSED')
  })

  it('marca como avaliado assim que existe avaliação', () => {
    const invitation = reviewedInvitation()

    expect(invitationState(invitation, invitation.expiresAt)).toBe('REVIEWED')
  })

  it('fecha o convite cancelado, mesmo com avaliação', () => {
    const canceledAt = new Date('2026-12-12T10:00:00.000Z')

    expect(invitationState(storedInvitation({ canceledAt }), issuedAt)).toBe('CLOSED')
    expect(invitationState(reviewedInvitation({ canceledAt }), issuedAt)).toBe('CLOSED')
  })
})

describe('edição pelo convite', () => {
  it('permite editar até o fim do 7º dia depois da primeira avaliação', () => {
    const invitation = reviewedInvitation()
    const deadline = invitationEditDeadline(invitation)

    expect(deadline).toEqual(new Date('2026-12-19T03:00:00.000Z'))
    expect(canEditInvitationReviews(invitation, lastInstant(deadline!))).toBe(true)
    expect(canEditInvitationReviews(invitation, deadline!)).toBe(false)
  })

  it('não tem prazo de edição sem avaliação nem com o convite cancelado', () => {
    expect(invitationEditDeadline(storedInvitation())).toBeNull()
    expect(canEditInvitationReviews(storedInvitation(), issuedAt)).toBe(false)
    expect(canEditInvitationReviews(reviewedInvitation({ canceledAt: issuedAt }), issuedAt)).toBe(
      false,
    )
  })
})

describe('maskEmail', () => {
  it('mostra só a primeira letra e o domínio', () => {
    expect(maskEmail('lia@mail.com')).toBe('l•••@mail.com')
    expect(maskEmail(null)).toBeNull()
  })
})
