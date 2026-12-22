import { describe, expect, it, vi } from 'vitest'

import type { Mailer } from '@server/shared/email/mailer.port'

import type { BlockedContactLimiter } from '../../../application/ports/blocked-contact-limiter.port'
import type { BlockedContactTokenService } from '../../../application/ports/blocked-contact-token.port'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { SendBlockedAccountMessageUseCase } from '../../../application/use-cases/send-blocked-account-message.use-case'
import type { User } from '../../../domain/user.entity'

const user: User = {
  id: 'user-1',
  tenantId: 'tenant-1',
  name: 'Ana Souza',
  email: 'ana@example.test',
  passwordHash: 'hash',
  role: 'OWNER',
  active: true,
  membershipApprovedAt: new Date(),
  emailVerifiedAt: new Date(),
  tenantStatus: 'BLOCKED',
  tenantName: 'Imobiliária Sol',
  tenantSlug: 'imobiliaria-sol',
}

function createUseCase({
  currentUser = user as User | null,
  supportEmail = 'contact@donethink.com' as string | undefined,
  allowed = true,
  send = vi.fn().mockResolvedValue(undefined),
  release = vi.fn().mockResolvedValue(undefined),
} = {}) {
  const tokens: BlockedContactTokenService = {
    issue: vi.fn(),
    verify: vi.fn().mockResolvedValue({ userId: 'user-1' }),
  }
  const users = { findById: vi.fn().mockResolvedValue(currentUser) } as unknown as UserRepository
  const limiter: BlockedContactLimiter = {
    consume: vi.fn().mockResolvedValue({ allowed, retryAfter: 3600 }),
    release,
  }
  const mailer: Mailer = { send }
  const useCase = new SendBlockedAccountMessageUseCase(
    tokens,
    users,
    limiter,
    mailer,
    () => supportEmail,
  )
  return { useCase, limiter, mailer }
}

const input = { contactToken: 'token', subject: 'Quero entender', message: 'Por que bloquearam?' }

describe('SendBlockedAccountMessageUseCase', () => {
  it('sends the message to the support address with the account details and reply-to', async () => {
    const { useCase, mailer, limiter } = createUseCase()

    await useCase.execute(input)

    expect(limiter.consume).toHaveBeenCalledWith('user-1')
    expect(limiter.release).not.toHaveBeenCalled()
    expect(mailer.send).toHaveBeenCalledWith({
      to: 'contact@donethink.com',
      replyTo: 'ana@example.test',
      subject: '[Conta bloqueada] imobiliaria-sol - Quero entender',
      html: expect.stringContaining('Por que bloquearam?'),
      text: expect.stringContaining('Por que bloquearam?'),
    })
    const { html, text } = vi.mocked(mailer.send).mock.calls[0][0]
    for (const body of [html, text])
      for (const detail of [
        'Ana Souza',
        'ana@example.test',
        'OWNER',
        'Imobiliária Sol',
        'imobiliaria-sol',
        'tenant-1',
        'Quero entender',
      ])
        expect(body).toContain(detail)
  })

  it('escapes HTML in the subject and message', async () => {
    const { useCase, mailer } = createUseCase()

    await useCase.execute({
      ...input,
      subject: '<b>Ajuda</b>',
      message: '<script>alert("x")</script>',
    })

    const { html } = vi.mocked(mailer.send).mock.calls[0][0]
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>Ajuda</b>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('keeps the email subject on one line', async () => {
    const { useCase, mailer } = createUseCase()

    await useCase.execute({ ...input, subject: 'Linha 1\r\nBcc: alguem@example.test' })

    expect(vi.mocked(mailer.send).mock.calls[0][0].subject).toBe(
      '[Conta bloqueada] imobiliaria-sol - Linha 1 Bcc: alguem@example.test',
    )
  })

  it.each([
    ['active', { ...user, tenantStatus: 'ACTIVE' as const }],
    ['missing', null],
  ])('refuses when the account is %s instead of blocked', async (_label, currentUser) => {
    const { useCase, mailer, limiter } = createUseCase({ currentUser })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 409,
      code: 'ACCOUNT_NOT_BLOCKED',
    })
    expect(limiter.consume).not.toHaveBeenCalled()
    expect(mailer.send).not.toHaveBeenCalled()
  })

  it('refuses without SUPPORT_EMAIL', async () => {
    const { useCase, mailer } = createUseCase({ supportEmail: '' })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 503,
      code: 'SUPPORT_CONTACT_NOT_CONFIGURED',
    })
    expect(mailer.send).not.toHaveBeenCalled()
  })

  it('refuses a second message inside the limit window', async () => {
    const { useCase, mailer } = createUseCase({ allowed: false })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 429,
      code: 'BLOCKED_CONTACT_LIMIT_REACHED',
      retryAfter: 3600,
    })
    expect(mailer.send).not.toHaveBeenCalled()
  })

  it('gives the limit back when the email provider fails', async () => {
    const { useCase, limiter } = createUseCase({
      send: vi.fn().mockRejectedValue(new Error('ses down')),
    })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_DELIVERY_FAILED',
      message: 'Não foi possível enviar a mensagem. Tente novamente em alguns minutos.',
    })
    expect(limiter.consume).toHaveBeenCalledTimes(1)
    expect(limiter.release).toHaveBeenCalledWith('user-1')
  })

  it('still reports the delivery failure when giving the limit back fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { useCase } = createUseCase({
      send: vi.fn().mockRejectedValue(new Error('ses down')),
      release: vi.fn().mockRejectedValue(new Error('db down')),
    })

    await expect(useCase.execute(input)).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_DELIVERY_FAILED',
    })
    expect(log).toHaveBeenCalledWith(
      '[blocked-contact] Limit release failed.',
      expect.objectContaining({ name: 'Error' }),
    )
  })
})
