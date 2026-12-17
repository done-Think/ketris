import { describe, expect, it, vi } from 'vitest'
import { ConfirmSignupVerificationUseCase } from '../../../application/use-cases/confirm-signup-verification.use-case'
import {
  account,
  verificationCode,
  verificationDeps,
  verificationRecord,
} from './email-verification.fixtures'
const input = { email: 'ana@example.test', tenantId: 't1', code: verificationCode }
function setup() {
  const d = verificationDeps()
  vi.mocked(d.users.findByEmail).mockResolvedValue(account({ emailVerifiedAt: null }))
  vi.mocked(d.codes.findLatest).mockResolvedValue(
    verificationRecord({ purpose: 'SIGNUP', targetEmail: input.email }),
  )
  return {
    ...d,
    useCase: new ConfirmSignupVerificationUseCase(
      d.users,
      d.codes,
      d.tokens,
      d.refresh,
      d.attempts,
    ),
  }
}
describe('ConfirmSignupVerificationUseCase', () => {
  it('issues a session only after confirming the proof and reloading the verified account', async () => {
    const d = setup()
    const result = await d.useCase.execute(input)
    expect(result.outcome).toBe('REGISTERED')
    expect(d.codes.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't1', userId: 'u1', purpose: 'SIGNUP' }),
    )
    expect(d.tokens.sign).toHaveBeenCalled()
    expect(d.refresh.create).toHaveBeenCalledTimes(1)
  })
  it('does not grant access to an unapproved broker even after proving the e-mail', async () => {
    const d = setup()
    vi.mocked(d.users.findById).mockResolvedValue(
      account({ role: 'AGENT', membershipApprovedAt: null }),
    )
    await expect(d.useCase.execute(input)).resolves.toEqual({
      outcome: 'PENDING_APPROVAL',
      email: input.email,
    })
    expect(d.tokens.sign).not.toHaveBeenCalled()
    expect(d.refresh.create).not.toHaveBeenCalled()
  })
  it.each([
    null,
    verificationRecord({ purpose: 'SIGNUP', targetEmail: input.email, consumedAt: new Date() }),
    verificationRecord({ purpose: 'SIGNUP', targetEmail: input.email, attempts: 5 }),
    verificationRecord({ purpose: 'SIGNUP', targetEmail: input.email, expiresAt: new Date(0) }),
  ])(
    'rejects a missing, consumed, exhausted or expired proof without issuing tokens',
    async (proof) => {
      const d = setup()
      vi.mocked(d.codes.findLatest).mockResolvedValue(proof)
      await expect(d.useCase.execute(input)).rejects.toMatchObject({
        code: 'INVALID_EMAIL_VERIFICATION_CODE',
      })
      expect(d.codes.confirm).not.toHaveBeenCalled()
      expect(d.tokens.sign).not.toHaveBeenCalled()
    },
  )
  it('counts a wrong attempt and does not confirm another account', async () => {
    const d = setup()
    await expect(d.useCase.execute({ ...input, code: '999999' })).rejects.toMatchObject({
      code: 'INVALID_EMAIL_VERIFICATION_CODE',
    })
    expect(d.codes.incrementAttempts).toHaveBeenCalledWith('proof-1', 'u1', 't1')
    expect(d.codes.confirm).not.toHaveBeenCalled()
  })
  it('does not issue a session if another request already consumed the proof or the account was blocked', async () => {
    const d = setup()
    vi.mocked(d.codes.confirm).mockResolvedValue(false)
    await expect(d.useCase.execute(input)).rejects.toMatchObject({
      code: 'INVALID_EMAIL_VERIFICATION_CODE',
    })
    expect(d.tokens.sign).not.toHaveBeenCalled()
    vi.mocked(d.codes.confirm).mockResolvedValue(true)
    vi.mocked(d.users.findById).mockResolvedValue(account({ active: false }))
    await expect(d.useCase.execute(input)).rejects.toMatchObject({ code: 'ACCOUNT_DEACTIVATED' })
    expect(d.refresh.create).not.toHaveBeenCalled()
  })
  it('blocks with 429 when the e-mail failure budget is spent, before looking up the account or code', async () => {
    const d = setup()
    vi.mocked(d.attempts.isBlocked).mockResolvedValue(true)
    await expect(d.useCase.execute({ ...input, email: 'ANA@example.test' })).rejects.toMatchObject({
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    })
    expect(d.attempts.isBlocked).toHaveBeenCalledWith('SIGNUP_VERIFICATION', 'ana@example.test')
    expect(d.users.findByEmail).not.toHaveBeenCalled()
    expect(d.codes.confirm).not.toHaveBeenCalled()
  })

  it('records a failure only when the code is wrong and never on a successful confirmation', async () => {
    const d = setup()
    await d.useCase.execute(input)
    expect(d.attempts.recordFailure).not.toHaveBeenCalled()
    await expect(d.useCase.execute({ ...input, code: '999999' })).rejects.toMatchObject({
      code: 'INVALID_EMAIL_VERIFICATION_CODE',
    })
    expect(d.attempts.recordFailure).toHaveBeenCalledTimes(1)
    expect(d.attempts.recordFailure).toHaveBeenCalledWith('SIGNUP_VERIFICATION', input.email)
  })
})
