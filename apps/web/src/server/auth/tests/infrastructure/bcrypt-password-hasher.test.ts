import bcrypt from 'bcryptjs'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BcryptPasswordHasher } from '../../infrastructure/bcrypt-password-hasher'

const hasher = new BcryptPasswordHasher()
afterEach(() => vi.restoreAllMocks())

describe('new password limit without affecting legacy credentials', () => {
  it.each(['a'.repeat(73), 'é'.repeat(37), '😀'.repeat(19)])(
    'rejects a password over 72 bytes before bcrypt',
    async (password) => {
      const hash = vi.spyOn(bcrypt, 'hash')
      await expect(hasher.hash(password)).rejects.toMatchObject({
        code: 'PASSWORD_TOO_LONG',
        status: 400,
      })
      expect(hash).not.toHaveBeenCalled()
    },
  )
  it.each(['a'.repeat(72), 'é'.repeat(36), '😀'.repeat(18)])(
    'accepts the exact UTF-8 limit without truncating',
    async (password) => {
      const result = await hasher.hash(password)
      expect(await hasher.compare(password, result)).toBe(true)
    },
  )
  it('keeps verifying old passwords longer than the new password limit', async () => {
    const legacyPassword = 'a'.repeat(80)
    const legacyHash = await bcrypt.hash(legacyPassword, 4)
    expect(await hasher.compare(legacyPassword, legacyHash)).toBe(true)
  })
})
