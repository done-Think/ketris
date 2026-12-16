import { describe, expect, it } from 'vitest'

import { createTenantAdminRequestSchema } from '../../schemas/create-tenant-admin.schema'

describe('createTenantAdminRequestSchema', () => {
  it('accepts a password of exactly 72 bytes', () => {
    const result = createTenantAdminRequestSchema.safeParse({
      name: 'Admin da Imobiliária',
      email: 'admin@imobiliaria.dev',
      password: 'a'.repeat(72),
    })

    expect(result.success).toBe(true)
  })

  it('rejects a password over 72 bytes even with fewer than 72 characters', () => {
    const result = createTenantAdminRequestSchema.safeParse({
      name: 'Admin da Imobiliária',
      email: 'admin@imobiliaria.dev',
      password: 'é'.repeat(40),
    })

    expect(result.success).toBe(false)
    expect(result.success ? undefined : result.error.issues[0]?.message).toBe(
      'Senha muito longa. Use menos caracteres.',
    )
  })
})
