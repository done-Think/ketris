import { describe, expect, it } from 'vitest'

import { createPlatformAdminRequestSchema } from '../../schemas/create-platform-admin.schema'

describe('createPlatformAdminRequestSchema', () => {
  it('aceita payload válido', () => {
    const result = createPlatformAdminRequestSchema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: 'senha-longa-123',
      role: 'ADMIN',
    })

    expect(result.success).toBe(true)
  })

  it('rejeita senha curta', () => {
    const result = createPlatformAdminRequestSchema.safeParse({
      name: 'Sócio Ketris',
      email: 'socio@ketris.dev',
      password: '123',
      role: 'AGENT',
    })

    expect(result.success).toBe(false)
  })

  it('rejeita senha acima de 72 bytes mesmo com menos de 72 caracteres', () => {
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
