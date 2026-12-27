import { describe, expect, it } from 'vitest'

import { HmacReviewInvitationTokens } from '../../infrastructure/hmac-review-invitation-tokens'

describe('HmacReviewInvitationTokens', () => {
  it('gera sempre o mesmo link de 43 caracteres para o mesmo convite e guarda só o hash', () => {
    const tokens = new HmacReviewInvitationTokens(() => 'secret-1')

    const first = tokens.issue('invitation-1')
    const again = tokens.issue('invitation-1')

    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(again).toEqual(first)
    expect(first.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(first.tokenHash).toBe(tokens.hash(first.token))
    expect(first.tokenHash).not.toContain(first.token)
  })

  it('muda o link quando muda o convite ou o segredo', () => {
    const tokens = new HmacReviewInvitationTokens(() => 'secret-1')

    expect(tokens.issue('invitation-2').token).not.toBe(tokens.issue('invitation-1').token)
    expect(new HmacReviewInvitationTokens(() => 'secret-2').issue('invitation-1').token).not.toBe(
      tokens.issue('invitation-1').token,
    )
  })

  it('recusa gerar link sem segredo configurado', () => {
    const tokens = new HmacReviewInvitationTokens(() => undefined)

    expect(() => tokens.issue('invitation-1')).toThrow(
      expect.objectContaining({ status: 503, code: 'REVIEW_INVITATION_UNAVAILABLE' }),
    )
  })
})
