import { describe, expect, it } from 'vitest'

import { createLoginSchema } from '../../schemas/login-schema'

const schema = createLoginSchema((key) => key)

describe('loginSchema', () => {
  it('normalizes the e-mail and accepts filled credentials', () => {
    const result = schema.parse({
      email: '  ADMIN@KETRIS.DEV ',
      password: 'senha-existente',
    })

    expect(result).toEqual({
      email: 'admin@ketris.dev',
      password: 'senha-existente',
    })
  })

  it('rejects an invalid e-mail and an empty password', () => {
    const result = schema.safeParse({ email: 'invalido', password: '' })

    expect(result.success).toBe(false)
  })

  it('routes each validation message through the translator with the right key', () => {
    const translated = createLoginSchema((key) => `translated:${key}`)
    const result = translated.safeParse({ email: '', password: '' })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'translated:emailRequired',
    )
  })
})
