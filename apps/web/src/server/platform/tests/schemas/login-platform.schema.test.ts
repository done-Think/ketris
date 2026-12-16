import { describe, expect, it } from 'vitest'

import { loginPlatformRequestSchema } from '../../schemas/login-platform.schema'

describe('loginPlatformRequestSchema', () => {
  it('accepts a valid payload', () => {
    const result = loginPlatformRequestSchema.safeParse({
      email: 'alysson@ketris.dev',
      password: 'qualquer-coisa',
    })

    expect(result.success).toBe(true)
  })

  it('rejects an invalid e-mail', () => {
    const result = loginPlatformRequestSchema.safeParse({
      email: 'nao-e-email',
      password: 'qualquer-coisa',
    })

    expect(result.success).toBe(false)
  })

  it('rejects an empty password', () => {
    const result = loginPlatformRequestSchema.safeParse({
      email: 'alysson@ketris.dev',
      password: '',
    })

    expect(result.success).toBe(false)
  })
})
