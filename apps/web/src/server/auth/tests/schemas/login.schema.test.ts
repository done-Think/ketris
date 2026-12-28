import { describe, expect, it } from 'vitest'

import { loginRequestSchema } from '../../schemas/login.schema'

describe('loginRequestSchema', () => {
  it('accepts a valid e-mail and password', () => {
    const result = loginRequestSchema.safeParse({ email: 'ana@ketris.dev', password: 'segredo123' })

    expect(result.success).toBe(true)
  })

  it('leaves the locale out when the client does not send it', () => {
    const result = loginRequestSchema.parse({ email: 'ana@ketris.dev', password: 'segredo123' })

    expect(result).not.toHaveProperty('locale')
  })

  it('rejects an e-mail with an invalid format', () => {
    const result = loginRequestSchema.safeParse({ email: 'nao-e-email', password: 'segredo123' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['email'])
    }
  })

  it('rejects an empty password', () => {
    const result = loginRequestSchema.safeParse({ email: 'ana@ketris.dev', password: '' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['password'])
    }
  })

  it('rejects a payload without the required fields', () => {
    const result = loginRequestSchema.safeParse({})

    expect(result.success).toBe(false)
  })

  it('rejects unknown extra fields', () => {
    const result = loginRequestSchema.safeParse({
      email: 'ana@ketris.dev',
      password: 'segredo123',
      campoExtra: 'qualquer',
    })

    expect(result.success).toBe(false)
  })
})
