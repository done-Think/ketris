import { act, renderHook, waitFor } from '@testing-library/react'
import { signIn } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useRegister } from '../../hooks/use-register'
import { registrationService } from '../../services/registration-service'
import type { RegistrationDetailsFormValues } from '../../types/registration'
import { AuthQueryTestProvider } from '../fixtures/auth-query-provider'

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }))
vi.mock('@/i18n/navigation', async () => ({
  ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
  useRouter: () => router,
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))
vi.mock('../../services/registration-service', () => ({
  registrationService: { register: vi.fn() },
}))

const values: RegistrationDetailsFormValues = {
  profile: 'owner',
  fullName: 'Ana Proprietária',
  email: 'ana@ketris.dev',
  phone: '(11) 99999-9999',
  password: 'senha-longa-123',
  passwordConfirmation: 'senha-longa-123',
  creci: '',
  cpf: '529.982.247-25',
  cnpj: '11.222.333/0001-81',
  document: '',
  acceptTerms: true,
}
const verification = {
  outcome: 'PENDING_EMAIL_VERIFICATION' as const,
  email: values.email,
  tenantId: 't1',
  emailSent: true,
}
function renderRegister() {
  return renderHook(() => useRegister(), { wrapper: AuthQueryTestProvider })
}

describe('useRegister', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(registrationService.register).mockResolvedValue(verification)
    vi.mocked(signIn).mockResolvedValue({ error: null, ok: true, status: 200, url: null })
  })
  it('keeps phone and consent, omits the password confirmation and waits for the e-mail proof without creating a session', async () => {
    const { result } = renderRegister()
    await act(async () => {
      expect(await result.current.register(values)).toBe(true)
    })
    expect(registrationService.register).toHaveBeenCalledWith({
      profile: values.profile,
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      password: values.password,
      cpf: values.cpf,
      acceptTerms: true,
      locale: 'pt-BR',
    })
    await waitFor(() => expect(result.current.pendingEmailVerification).toEqual(verification))
    expect(signIn).not.toHaveBeenCalled()
    expect(router.replace).not.toHaveBeenCalled()
  })
  it('keeps the CRECI and the selected agency for the broker', async () => {
    const { result } = renderRegister()
    await act(async () => {
      await result.current.register({
        ...values,
        profile: 'broker',
        agencyId: 'agency-1',
        creci: '12345-F',
      })
    })
    expect(registrationService.register).toHaveBeenCalledWith(
      expect.objectContaining({ agencyId: 'agency-1', creci: '12345-F' }),
    )
  })

  it('preserves the optional CRECI for agency', async () => {
    const { result } = renderRegister()
    await act(async () => {
      await result.current.register({ ...values, profile: 'agency', creci: ' MG-12345-J ' })
    })
    expect(registrationService.register).toHaveBeenCalledWith(
      expect.objectContaining({ profile: 'agency', creci: 'MG-12345-J', cnpj: values.cnpj }),
    )
  })

  it.each(['owner', 'developer'] as const)('does not send a CRECI for %s', async (profile) => {
    const { result } = renderRegister()
    await act(async () => {
      await result.current.register({ ...values, profile, creci: 'MG-12345-J' })
    })
    expect(registrationService.register).toHaveBeenCalledWith(
      expect.not.objectContaining({ creci: expect.anything() }),
    )
  })

  it.each(['agency', 'developer', 'condoManager'] as const)(
    'sends the CNPJ and never the CPF for %s',
    async (profile) => {
      const { result } = renderRegister()
      await act(async () => {
        await result.current.register({ ...values, profile })
      })
      const sent = vi.mocked(registrationService.register).mock.calls[0][0]
      expect(sent).toMatchObject({ cnpj: values.cnpj })
      expect(sent).not.toHaveProperty('cpf')
    },
  )

  it('shows pending approval only after the real confirmation, without granting a session', async () => {
    const { result } = renderRegister()
    await act(async () => {
      await result.current.register(values)
    })
    await act(async () => {
      await result.current.completeEmailVerification({
        outcome: 'PENDING_APPROVAL',
        email: values.email,
      })
    })
    await waitFor(() => expect(result.current.pendingApproval).toBe(true))
    expect(result.current.pendingEmailVerification).toBeNull()
    expect(signIn).not.toHaveBeenCalled()
  })
  it('keeps the created account if the e-mail provider fails and allows resending at the confirmation step', async () => {
    vi.mocked(registrationService.register).mockResolvedValue({ ...verification, emailSent: false })
    const { result } = renderRegister()
    await act(async () => {
      expect(await result.current.register(values)).toBe(true)
    })
    await waitFor(() => expect(result.current.pendingEmailVerification?.emailSent).toBe(false))
    expect(signIn).not.toHaveBeenCalled()
  })
  it.each([
    ['AGENCY_NOT_FOUND', 'Imobiliária não encontrada. Tente buscar novamente.'],
    ['EMAIL_ALREADY_IN_USE', 'Já existe uma conta com este e-mail.'],
    ['UNKNOWN', 'Não foi possível concluir o cadastro. Tente novamente.'],
  ])('translates the %s error by its code', async (code, message) => {
    vi.mocked(registrationService.register).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: { code } } },
    })
    const { result } = renderRegister()
    await act(async () => {
      expect(await result.current.register(values)).toBe(false)
    })
    await waitFor(() => expect(result.current.error).toBe(message))
    expect(signIn).not.toHaveBeenCalled()
  })
})
