import { describe, expect, it } from 'vitest'

import { createPlatformAdminSchema } from '../../schemas/create-platform-admin-schema'

const schema = createPlatformAdminSchema((key) => key)

describe('createPlatformAdminSchema', () => {
  it('accepts a valid payload with matching passwords', () => {
    const result = schema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: 'senha-longa-123',
      confirmPassword: 'senha-longa-123',
      role: 'ADMIN',
    })

    expect(result.success).toBe(true)
  })

  it('rejects when the passwords do not match', () => {
    const result = schema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: 'senha-longa-123',
      confirmPassword: 'outra-senha',
      role: 'ADMIN_AGENT',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['confirmPassword'])
    }
  })

  it('rejects a password shorter than 8 characters', () => {
    const result = schema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: '123',
      confirmPassword: '123',
      role: 'AGENT',
    })

    expect(result.success).toBe(false)
  })

  it('routes each validation message through the translator with the right key', () => {
    const translated = createPlatformAdminSchema((key) => `translated:${key}`)
    const result = translated.safeParse({
      name: '',
      email: 'socio@ketris.dev',
      password: 'senha-longa-123',
      confirmPassword: 'senha-longa-123',
    })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'translated:nameRequired',
    )
  })

  it('rejects a password longer than 72 bytes with the translated message', () => {
    const password = 'é'.repeat(40)
    const result = schema.safeParse({
      name: 'Admin da Imobiliária',
      email: 'admin@imobiliaria.dev',
      password,
      confirmPassword: password,
      role: 'ADMIN',
    })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe('passwordTooLong')
  })
})
