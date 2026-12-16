import { describe, expect, it } from 'vitest'

import { refreshTokenRequestSchema } from '../../schemas/refresh-token.schema'

describe('refreshTokenRequestSchema', () => {
  it('accepts a non-empty refreshToken', () => {
    const result = refreshTokenRequestSchema.safeParse({ refreshToken: 'algum-token' })

    expect(result.success).toBe(true)
  })

  it('rejects an empty refreshToken', () => {
    const result = refreshTokenRequestSchema.safeParse({ refreshToken: '' })

    expect(result.success).toBe(false)
  })

  it('rejects a payload without refreshToken', () => {
    const result = refreshTokenRequestSchema.safeParse({})

    expect(result.success).toBe(false)
  })
})
