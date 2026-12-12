import { configureInstagramTestEnv } from '../fixtures/environment'
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EncryptedInstagramTokenVault, mediaSignature } from '../../infrastructure/token-vault'
import { instagramTokenContext } from '../../domain/token-context'
import { connection } from '../fixtures/instagram'
import { legacyDeletionStatus, verifyInstagramSignedRequest } from '../../http/signed-request'

beforeEach(configureInstagramTestEnv)
afterEach(() => vi.unstubAllEnvs())

describe('Instagram token and callback protection', () => {
  it('binds the token to the tenant, connection owner and destination account', () => {
    const vault = new EncryptedInstagramTokenVault()
    const owner = connection()
    const context = instagramTokenContext(owner)
    const ciphertext = vault.encrypt('personal-token', context)
    expect(vault.decrypt(ciphertext, context)).toBe('personal-token')
    for (const changed of [
      { ...owner, tenantId: 'other-tenant' },
      { ...owner, connectedBy: 'other-user' },
      { ...owner, accountId: 'other-account' },
    ])
      expect(() => vault.decrypt(ciphertext, instagramTokenContext(changed))).toThrow()
    expect(() => vault.decrypt(ciphertext.replace(/^v3\./, 'v1.'), context)).toThrow()
  })
  it('encrypts with randomized IVs and tenant-bound authenticated encryption', () => {
    const vault = new EncryptedInstagramTokenVault()
    const ciphertext = vault.encrypt('secret-token', 'tenant-a')
    expect(ciphertext).not.toContain('secret-token')
    expect(ciphertext).not.toBe(vault.encrypt('secret-token', 'tenant-a'))
    expect(vault.decrypt(ciphertext, 'tenant-a')).toBe('secret-token')
    expect(() => vault.decrypt(ciphertext, 'tenant-b')).toThrow()
    expect(() => vault.decrypt(`${ciphertext}x`, 'tenant-a')).toThrow()
  })
  it('encrypts new tokens as v3 with a derived key, not with the configured key', () => {
    const vault = new EncryptedInstagramTokenVault()
    const ciphertext = vault.encrypt('personal-token', 'context')
    const [version, iv, tag, body] = ciphertext.split('.')
    expect(version).toBe('v3')
    const decipher = createDecipheriv(
      'aes-256-gcm',
      Buffer.alloc(32, 7),
      Buffer.from(iv, 'base64url'),
    )
    decipher.setAAD(Buffer.from('instagram:context:v3'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    expect(() =>
      Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]),
    ).toThrow()
    expect(() => vault.decrypt(ciphertext.replace(/^v3\./, 'v2.'), 'context')).toThrow()
  })
  it('still reads v2 tokens stored with the configured key before the derived keys', () => {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', Buffer.alloc(32, 7), iv)
    cipher.setAAD(Buffer.from('instagram:context:v2'))
    const body = Buffer.concat([cipher.update('legacy-token', 'utf8'), cipher.final()])
    const legacy = [
      'v2',
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      body.toString('base64url'),
    ].join('.')
    const vault = new EncryptedInstagramTokenVault()
    expect(vault.decrypt(legacy, 'context')).toBe('legacy-token')
    expect(() => vault.decrypt(legacy, 'other-context')).toThrow()
    expect(() => vault.decrypt(legacy.replace(/^v2\./, 'v3.'), 'context')).toThrow()
  })
  it('signs media URLs with a key of its own, not with the encryption key', () => {
    const path = 'job/0/1893456000'
    const rawKeySignature = createHmac('sha256', Buffer.alloc(32, 7))
      .update(`instagram-media:${path}`)
      .digest('base64url')
    expect(mediaSignature(path)).not.toBe(rawKeySignature)
    expect(mediaSignature(path)).toBe(mediaSignature(path))
    expect(mediaSignature(path)).not.toBe(mediaSignature('job/1/1893456000'))
  })
  it('validates Meta signed requests and rejects forged or stale callbacks', () => {
    const payload = Buffer.from(
      JSON.stringify({
        algorithm: 'HMAC-SHA256',
        user_id: '456',
        issued_at: Math.floor(Date.now() / 1000),
      }),
    ).toString('base64url')
    const signature = createHmac('sha256', 'test-app-secret').update(payload).digest('base64url')
    expect(verifyInstagramSignedRequest(`${signature}.${payload}`)).toBe('456')
    expect(() => verifyInstagramSignedRequest(`forged.${payload}`)).toThrow()
    const old = Buffer.from(
      JSON.stringify({ algorithm: 'HMAC-SHA256', user_id: '456', issued_at: 1 }),
    ).toString('base64url')
    expect(() =>
      verifyInstagramSignedRequest(
        `${createHmac('sha256', 'test-app-secret').update(old).digest('base64url')}.${old}`,
      ),
    ).toThrow()
  })
  it('keeps accepting a signed receipt issued before deletion requests were recorded', () => {
    const code = 'c7d71430-964b-41e4-a8bd-f32bbd4bb11b'
    const completedAt = new Date().toISOString()
    const payload = Buffer.from(JSON.stringify({ code, completedAt })).toString('base64url')
    const signature = createHmac('sha256', 'test-app-secret')
      .update(`deletion:${payload}`)
      .digest('base64url')
    expect(legacyDeletionStatus(`${payload}.${signature}`)).toEqual({
      code,
      status: 'completed',
      requestedAt: null,
      completedAt: new Date(completedAt),
    })
    expect(() => legacyDeletionStatus(`${payload}.${signature}x`)).toThrow()
  })
})
