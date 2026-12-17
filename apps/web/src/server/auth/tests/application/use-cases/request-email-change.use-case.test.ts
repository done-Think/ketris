import { describe, expect, it, vi } from 'vitest'
import { RequestEmailChangeUseCase } from '../../../application/use-cases/request-email-change.use-case'
import { account, verificationDeps } from './email-verification.fixtures'
vi.mock('../../../application/password-reset-email', () => ({
  buildEmailVerificationEmail: vi.fn().mockResolvedValue({
    subject: 'Confirmação',
    text: 'Código de teste',
    html: '<p>Código de teste</p>',
  }),
}))
const input = {
  actorId: 'u1',
  actorTenantId: 't1',
  actorRole: 'OWNER' as const,
  email: 'NEXT@example.test',
  locale: 'pt-BR' as const,
}
function setup() {
  const d = verificationDeps()
  return { ...d, useCase: new RequestEmailChangeUseCase(d.users, d.codes, d.mailer) }
}
describe('RequestEmailChangeUseCase', () => {
  it('keeps the current e-mail and sends the proof only to the new normalized address', async () => {
    const d = setup()
    await d.useCase.execute(input)
    expect(d.codes.replace).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        tenantId: 't1',
        targetEmail: 'next@example.test',
        purpose: 'EMAIL_CHANGE',
      }),
    )
    expect(d.users.update).not.toHaveBeenCalled()
    expect(d.mailer.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'next@example.test' }))
  })
  it('lets management start correcting an unverified account without changing its identity', async () => {
    const d = setup()
    vi.mocked(d.users.findById).mockResolvedValue(account({ id: 'target', emailVerifiedAt: null }))
    await d.useCase.execute({ ...input, targetUserId: 'target' })
    expect(d.codes.replace).toHaveBeenCalledWith(expect.objectContaining({ userId: 'target' }))
    expect(d.users.update).not.toHaveBeenCalled()
  })
  it('prevents a broker from starting a change for someone else and does not leak an account of another tenant', async () => {
    const d = setup()
    await expect(
      d.useCase.execute({ ...input, actorRole: 'AGENT', targetUserId: 'target' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(d.users.findById).not.toHaveBeenCalled()
    vi.mocked(d.users.findById).mockResolvedValue(account({ tenantId: 'foreign' }))
    await expect(d.useCase.execute(input)).rejects.toMatchObject({ code: 'USER_NOT_FOUND' })
    expect(d.codes.replace).not.toHaveBeenCalled()
  })
  it('does not send when the address did not change, is already in use in the tenant or resending is limited', async () => {
    const d = setup()
    await d.useCase.execute({ ...input, email: 'ana@example.test' })
    expect(d.mailer.send).not.toHaveBeenCalled()
    vi.mocked(d.users.findByEmail).mockResolvedValue(account({ id: 'other' }))
    await expect(d.useCase.execute(input)).rejects.toMatchObject({ code: 'EMAIL_ALREADY_IN_USE' })
    vi.mocked(d.users.findByEmail).mockResolvedValue(null)
    vi.mocked(d.codes.replace).mockResolvedValue(null)
    await expect(d.useCase.execute(input)).rejects.toMatchObject({ code: 'RATE_LIMIT_EXCEEDED' })
    expect(d.mailer.send).not.toHaveBeenCalled()
  })
  it('turns a delivery failure into 502 with its cause, without hiding a database failure', async () => {
    const d = setup()
    const delivery = Object.assign(new Error('SES indisponível'), { name: 'MessageRejected' })
    vi.mocked(d.mailer.send).mockRejectedValue(delivery)
    await expect(d.useCase.execute(input)).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_DELIVERY_FAILED',
      cause: delivery,
    })
    const failure = new Error('banco indisponível')
    vi.mocked(d.codes.replace).mockRejectedValue(failure)
    await expect(d.useCase.execute(input)).rejects.toBe(failure)
  })
})
