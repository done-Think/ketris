import { describe, expect, it } from 'vitest'

import { createPlatformAdminRequestSchema } from '../../schemas/create-platform-admin.schema'

describe('createPlatformAdminRequestSchema', () => {
  it('accepts a valid payload', () => {
    const result = createPlatformAdminRequestSchema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: 'senha-longa-123',
      role: 'ADMIN',
    })

    expect(result.success).toBe(true)
  })

  it('rejects a short password', () => {
    const result = createPlatformAdminRequestSchema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: '123',
      role: 'AGENT',
    })

    expect(result.success).toBe(false)
  })

  it('rejects a password over 72 bytes even with fewer than 72 characters', () => {
    const result = createPlatformAdminRequestSchema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: 'é'.repeat(40),
      role: 'ADMIN',
    })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'Senha muito longa. Use menos caracteres.',
    )
  })
})
