import { describe, expect, it } from 'vitest'

import { createPlatformSignInSchema } from '../../schemas/platform-sign-in-schema'

const schema = createPlatformSignInSchema((key) => key)

describe('platformSignInSchema', () => {
  it('accepts a valid e-mail and password', () => {
    const result = schema.safeParse({
      email: 'alysson@ketris.dev',
      password: 'segredo123',
    })

    expect(result.success).toBe(true)
  })

  it('rejects an invalid e-mail', () => {
    const result = schema.safeParse({ email: 'nao-e-email', password: 'segredo123' })

    expect(result.success).toBe(false)
  })

  it('rejects an empty e-mail or password', () => {
    expect(schema.safeParse({ email: '', password: 'x' }).success).toBe(false)
    expect(schema.safeParse({ email: 'alysson@ketris.dev', password: '' }).success).toBe(false)
  })

  it('routes each validation message through the translator with the right key', () => {
    const translated = createPlatformSignInSchema((key) => `translated:${key}`)
    const result = translated.safeParse({ email: '', password: '' })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'translated:emailRequired',
    )
  })
})
