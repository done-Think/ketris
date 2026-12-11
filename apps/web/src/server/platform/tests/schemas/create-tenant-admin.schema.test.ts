import { describe, expect, it } from 'vitest'

import { createTenantAdminRequestSchema } from '../../schemas/create-tenant-admin.schema'

describe('createTenantAdminRequestSchema', () => {
  it('aceita senha de exatamente 72 bytes', () => {
    const result = createTenantAdminRequestSchema.safeParse({
      name: 'Admin da Imobiliária',
      email: 'admin@imobiliaria.dev',
      password: 'a'.repeat(72),
    })

    expect(result.success).toBe(true)
  })

  it('rejeita senha acima de 72 bytes mesmo com menos de 72 caracteres', () => {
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
