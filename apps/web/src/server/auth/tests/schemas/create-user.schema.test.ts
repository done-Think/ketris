import { describe, expect, it } from 'vitest'

import { createUserRequestSchema } from '../../schemas/create-user.schema'

describe('createUserRequestSchema', () => {
  it('accepts a complete valid payload with role OWNER', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Proprietária',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
      role: 'OWNER',
    })

    expect(result.success).toBe(true)
  })

  it('accepts a complete valid payload with role AGENT', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
      role: 'AGENT',
    })

    expect(result.success).toBe(true)
  })

  it('defaults role to AGENT when omitted', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.role).toBe('AGENT')
    }
  })

  it('rejects role ADMIN, which does not exist for agency users', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
      role: 'ADMIN',
    })

    expect(result.success).toBe(false)
  })

  it('rejects a password shorter than 8 characters', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: '123',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['password'])
    }
  })

  it('rejects an empty name', () => {
    const result = createUserRequestSchema.safeParse({
      name: '',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
    })

    expect(result.success).toBe(false)
  })

  it('rejects an invalid e-mail', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Agente',
      email: 'nao-e-email',
      password: 'senha-longa-123',
    })

    expect(result.success).toBe(false)
  })

  it('rejects a role outside the enum', () => {
    const result = createUserRequestSchema.safeParse({
      name: 'Ana Agente',
      email: 'ana@ketris.dev',
      password: 'senha-longa-123',
      role: 'SUPERADMIN',
    })

    expect(result.success).toBe(false)
  })
})
