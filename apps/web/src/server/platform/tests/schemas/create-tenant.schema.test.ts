import { describe, expect, it } from 'vitest'

import { createTenantRequestSchema } from '../../schemas/create-tenant.schema'

describe('createTenantRequestSchema', () => {
  it('accepts a valid payload', () => {
    const result = createTenantRequestSchema.safeParse({
      name: 'Imobiliária Exemplo',
      slug: 'imobiliaria-exemplo',
    })

    expect(result.success).toBe(true)
  })

  it('rejects a slug with uppercase letters', () => {
    expect(
      createTenantRequestSchema.safeParse({ name: 'X', slug: 'Imobiliaria-Exemplo' }).success,
    ).toBe(false)
  })

  it('rejects a slug with a space', () => {
    expect(
      createTenantRequestSchema.safeParse({ name: 'X', slug: 'imobiliaria exemplo' }).success,
    ).toBe(false)
  })

  it('rejects a slug with an underscore', () => {
    expect(
      createTenantRequestSchema.safeParse({ name: 'X', slug: 'imobiliaria_exemplo' }).success,
    ).toBe(false)
  })

  it('rejects an empty name', () => {
    expect(createTenantRequestSchema.safeParse({ name: '', slug: 'valido' }).success).toBe(false)
  })
})
