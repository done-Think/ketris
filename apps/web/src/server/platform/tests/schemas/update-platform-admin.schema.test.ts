import { describe, expect, it } from 'vitest'

import { updatePlatformAdminRequestSchema } from '../../schemas/update-platform-admin.schema'

describe('updatePlatformAdminRequestSchema', () => {
  it('accepts when only the name is given', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({ name: 'Novo Nome' }).success).toBe(true)
  })

  it('accepts when only the e-mail is given', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({ email: 'novo@ketris.dev' }).success).toBe(
      true,
    )
  })

  it('accepts when only the role is given', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({ role: 'ADMIN_AGENT' }).success).toBe(true)
  })

  it('accepts when only the status is given', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({ active: true }).success).toBe(true)
  })

  it('rejects deactivation through PATCH', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({ active: false }).success).toBe(false)
  })

  it('rejects an empty body (no field given)', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({}).success).toBe(false)
  })

  it('rejects an invalid e-mail', () => {
    expect(updatePlatformAdminRequestSchema.safeParse({ email: 'nao-e-email' }).success).toBe(false)
  })
})
