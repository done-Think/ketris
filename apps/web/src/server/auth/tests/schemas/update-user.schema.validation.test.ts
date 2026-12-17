import { describe, expect, it } from 'vitest'

import { updateUserRequestSchema } from '../../schemas/update-user.schema'

describe('updateUserRequestSchema', () => {
  it('accepts a partial update of the name only', () => {
    const result = updateUserRequestSchema.safeParse({ name: 'Novo Nome' })

    expect(result.success).toBe(true)
  })

  it('accepts a role update to OWNER or AGENT', () => {
    expect(updateUserRequestSchema.safeParse({ role: 'OWNER' }).success).toBe(true)
    expect(updateUserRequestSchema.safeParse({ role: 'AGENT' }).success).toBe(true)
  })

  it('rejects role ADMIN, which does not exist for agency users', () => {
    const result = updateUserRequestSchema.safeParse({ role: 'ADMIN' })

    expect(result.success).toBe(false)
  })

  it('rejects an empty body (no field given)', () => {
    const result = updateUserRequestSchema.safeParse({})

    expect(result.success).toBe(false)
  })

  it('rejects an invalid e-mail', () => {
    const result = updateUserRequestSchema.safeParse({ email: 'nao-e-email' })

    expect(result.success).toBe(false)
  })
})
