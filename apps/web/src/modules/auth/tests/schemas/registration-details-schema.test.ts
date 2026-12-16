import { describe, expect, it } from 'vitest'

import { createRegistrationDetailsSchema } from '../../schemas/registration-details-schema'

const registrationDetailsSchema = createRegistrationDetailsSchema((key) => key)

const validDetails = {
  profile: 'owner' as const,
  fullName: 'Maria da Silva',
  email: 'MARIA@EMAIL.COM',
  phone: '(11) 99999-9999',
  password: 'senha-segura',
  passwordConfirmation: 'senha-segura',
  creci: '',
  cpf: '529.982.247-25',
  cnpj: '',
  document: '529.982.247-25',
  acceptTerms: true,
}

describe('registrationDetailsSchema', () => {
  it('accepts the data of a property owner and normalizes the e-mail', () => {
    const result = registrationDetailsSchema.parse(validDetails)

    expect(result.email).toBe('maria@email.com')
  })

  it('requires CRECI for the broker profile', () => {
    const result = registrationDetailsSchema.safeParse({ ...validDetails, profile: 'broker' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.creci).toContain('creciRequired')
    }
  })

  it('accepts optional companyName and agencyId only for the broker profile', () => {
    const withAgency = registrationDetailsSchema.safeParse({
      ...validDetails,
      profile: 'broker',
      creci: '00000-F',
      agencyId: 'agency-1',
      companyName: 'Minha Corretora',
    })

    expect(withAgency.success).toBe(true)
  })

  it('accepts an independent broker without agencyId', () => {
    const autonomous = registrationDetailsSchema.safeParse({
      ...validDetails,
      profile: 'broker',
      creci: '00000-F',
    })

    expect(autonomous.success).toBe(true)
    if (autonomous.success && autonomous.data.profile === 'broker') {
      expect(autonomous.data.agencyId).toBeUndefined()
    }
  })

  it('rejects different passwords and unaccepted terms', () => {
    const result = registrationDetailsSchema.safeParse({
      ...validDetails,
      passwordConfirmation: 'outra-senha',
      acceptTerms: false,
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.passwordConfirmation).toContain('passwordMismatch')
      expect(result.error.flatten().fieldErrors.acceptTerms).toContain('acceptTermsRequired')
    }
  })

  it('requires a valid CPF for people and a valid CNPJ for companies', () => {
    const noCpf = registrationDetailsSchema.safeParse({ ...validDetails, cpf: '' })
    expect(noCpf.success ? [] : noCpf.error.flatten().fieldErrors.cpf).toContain('cpfRequired')
    const badCpf = registrationDetailsSchema.safeParse({ ...validDetails, cpf: '111.111.111-11' })
    expect(badCpf.success ? [] : badCpf.error.flatten().fieldErrors.cpf).toContain('cpfInvalid')

    const company = { ...validDetails, profile: 'agency' as const, cpf: '' }
    const noCnpj = registrationDetailsSchema.safeParse(company)
    expect(noCnpj.success ? [] : noCnpj.error.flatten().fieldErrors.cnpj).toContain('cnpjRequired')
    const badCnpj = registrationDetailsSchema.safeParse({ ...company, cnpj: '11.222.333/0001-82' })
    expect(badCnpj.success ? [] : badCnpj.error.flatten().fieldErrors.cnpj).toContain('cnpjInvalid')
    expect(
      registrationDetailsSchema.safeParse({ ...company, cnpj: '11.222.333/0001-81' }).success,
    ).toBe(true)
  })

  it('routes each validation message through the translator with the right key', () => {
    const translated = createRegistrationDetailsSchema((key) => `translated:${key}`)
    const result = translated.safeParse({ ...validDetails, fullName: '' })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'translated:fullNameRequired',
    )
  })
})
