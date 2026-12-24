import { randomUUID } from 'node:crypto'

import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST } from '../../login/route'

describe('POST /api/auth/login (integration)', () => {
  const tenantSlug = `test-tenant-${randomUUID()}`
  const email = `login-${randomUUID()}@ketris.dev`
  const password = 'senha-correta-123'
  const deactivatedEmail = `login-deactivated-${randomUUID()}@ketris.dev`
  let tenantId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({ data: { name: 'Tenant Login', slug: tenantSlug } })
    tenantId = tenant.id

    await prisma.user.create({
      data: {
        tenantId,
        name: 'Login Teste',
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'OWNER',
      },
    })

    await prisma.user.create({
      data: {
        tenantId,
        name: 'Login Desativado',
        email: deactivatedEmail,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'AGENT',
        active: false,
      },
    })
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  function buildRequest(body: unknown): NextRequest {
    return new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
  }

  it('returns 200, the user in English (without senhaHash), access token and refresh token for correct credentials', async () => {
    const response = await POST(buildRequest({ email, password }))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.user).toEqual({
      id: expect.any(String),
      tenantId,
      name: 'Login Teste',
      email,
      avatarUrl: null,
      phone: null,
      creci: null,
      cpf: null,
      document: null,
      tenantCnpj: null,
      role: 'OWNER',
      active: true,
      pendingApproval: false,
    })
    expect(json.user).not.toHaveProperty('passwordHash')
    expect(json.user).not.toHaveProperty('nome')
    expect(json.user).not.toHaveProperty('papel')
    expect(json.user).not.toHaveProperty('ativo')
    expect(typeof json.accessToken).toBe('string')
    expect(typeof json.refreshToken).toBe('string')
  })

  it('keeps the stored locale when the login has no locale', async () => {
    await prisma.user.updateMany({ where: { tenantId, email }, data: { locale: 'en-US' } })

    const response = await POST(buildRequest({ email, password }))

    expect(response.status).toBe(200)
    const stored = await prisma.user.findFirstOrThrow({ where: { tenantId, email } })
    expect(stored.locale).toBe('en-US')
  })

  it('stores the locale sent with the login', async () => {
    await prisma.user.updateMany({ where: { tenantId, email }, data: { locale: 'en-US' } })

    const response = await POST(buildRequest({ email, password, locale: 'es-ES' }))

    expect(response.status).toBe(200)
    const stored = await prisma.user.findFirstOrThrow({ where: { tenantId, email } })
    expect(stored.locale).toBe('es-ES')
  })

  it('returns 401 with a generic message for a wrong password', async () => {
    const response = await POST(buildRequest({ email, password: 'senha-errada' }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('returns 401 with the same generic message for an unknown e-mail (anti-enumeration)', async () => {
    const response = await POST(buildRequest({ email: 'inexistente@ketris.dev', password }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('returns 403 ACCOUNT_DEACTIVATED for correct credentials of a deactivated account', async () => {
    const response = await POST(buildRequest({ email: deactivatedEmail, password }))
    const json = await response.json()

    expect(response.status).toBe(403)
    expect(json.error.code).toBe('ACCOUNT_DEACTIVATED')
  })

  it('returns 401 INVALID_CREDENTIALS (not ACCOUNT_DEACTIVATED) for a wrong password on a deactivated account', async () => {
    const response = await POST(buildRequest({ email: deactivatedEmail, password: 'senha-errada' }))
    const json = await response.json()

    expect(response.status).toBe(401)
    expect(json.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('returns 400 VALIDATION_ERROR when the body fails Zod validation', async () => {
    const response = await POST(buildRequest({ email: 'nao-e-email', password: '' }))
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('VALIDATION_ERROR')
    expect(json.error.issues.length).toBeGreaterThan(0)
  })

  it('returns 400 MALFORMED_JSON_BODY when the body is not valid JSON', async () => {
    const request = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: '{not-json',
      headers: { 'Content-Type': 'application/json' },
    })
    const response = await POST(request)
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('MALFORMED_JSON_BODY')
  })
})
