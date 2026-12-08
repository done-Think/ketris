import { randomUUID } from 'node:crypto'

import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { emailDigest } from '@server/auth/infrastructure/rate-limit-code-attempt-limiter'
import { prisma } from '@server/db/prisma'

import { POST as login } from '../../login/route'
import { POST as platformLogin } from '../../../platform/login/route'

const HOURLY_LIMIT = 10
const password = 'senha-correta-123'
const emails: string[] = []
let tenantId: string
const platformAdminIds: string[] = []

function post(url: string, body: unknown, ip: string) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  })
}

function expectRetryAfterWithinTheHour(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'))
  expect(seconds).toBeGreaterThan(3500)
  expect(seconds).toBeLessThanOrEqual(3600)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
}

function uniqueEmail(label: string) {
  const email = `${label}-${randomUUID()}@login-attempts.example.test`
  emails.push(email)
  return email
}

async function createUser(email: string) {
  await prisma.user.create({
    data: {
      tenantId,
      name: 'Login attempts',
      email,
      passwordHash: await bcrypt.hash(password, 4),
      role: 'OWNER',
    },
  })
}

describe('login failure budget per account (integration)', () => {
  beforeAll(async () => {
    tenantId = (
      await prisma.tenant.create({
        data: { name: 'Login attempt limit', slug: `login-attempts-${randomUUID()}` },
      })
    ).id
  })

  afterAll(async () => {
    for (const email of emails) {
      const hash = emailDigest(email)
      await prisma.$executeRaw`DELETE FROM "auth_rate_limit_buckets" WHERE "key" LIKE ${`%${hash}`}`
    }
    await prisma.platformAdminRefreshToken.deleteMany({
      where: { platformAdminId: { in: platformAdminIds } },
    })
    await prisma.platformAdmin.deleteMany({ where: { id: { in: platformAdminIds } } })
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('answers 429 to the right password after failures from different addresses spend the account budget', async () => {
    const email = uniqueEmail('tenant')
    await createUser(email)

    for (let index = 0; index < HOURLY_LIMIT; index += 1) {
      const response = await login(
        post(
          'http://localhost/api/auth/login',
          { email: index % 2 ? email.toUpperCase() : email, password: 'senha-errada' },
          `203.0.113.${index + 1}`,
        ),
      )
      expect(response.status).toBe(401)
    }

    const blocked = await login(
      post('http://localhost/api/auth/login', { email, password }, '198.51.100.99'),
    )
    expect(blocked.status).toBe(429)
    expectRetryAfterWithinTheHour(blocked)
    const body = await blocked.json()
    expect(body.error.code).toBe('RATE_LIMIT_EXCEEDED')
    expect(body.accessToken).toBeUndefined()
  })

  it('answers 429 for an unknown e-mail too, so blocking does not reveal accounts', async () => {
    const email = uniqueEmail('unknown')

    for (let index = 0; index < HOURLY_LIMIT; index += 1) {
      expect(
        (
          await login(
            post('http://localhost/api/auth/login', { email, password: 'x' }, '203.0.113.50'),
          )
        ).status,
      ).toBe(401)
    }

    expect(
      (
        await login(
          post('http://localhost/api/auth/login', { email, password: 'x' }, '203.0.113.51'),
        )
      ).status,
    ).toBe(429)
  })

  it('lets the account in again once the hourly window has passed', async () => {
    const email = uniqueEmail('expired')
    await createUser(email)
    const attempt = (body: { email: string; password: string }) =>
      login(post('http://localhost/api/auth/login', body, '203.0.113.40'))

    for (let index = 0; index < HOURLY_LIMIT; index += 1) await attempt({ email, password: 'x' })
    expect((await attempt({ email, password })).status).toBe(429)

    await prisma.$executeRaw`UPDATE "auth_rate_limit_buckets" SET "resetAt" = NOW() - INTERVAL '1 second' WHERE "key" LIKE ${`auth-code-attempts-hour:%${emailDigest(email)}`}`

    expect((await attempt({ email, password })).status).toBe(200)
  })

  it('keeps other accounts and successful logins outside the spent budget', async () => {
    const spent = uniqueEmail('spent')
    const other = uniqueEmail('other')
    await createUser(spent)
    await createUser(other)

    for (let index = 0; index < HOURLY_LIMIT - 1; index += 1) {
      await login(
        post('http://localhost/api/auth/login', { email: spent, password: 'x' }, '203.0.113.60'),
      )
    }
    expect(
      (
        await login(
          post('http://localhost/api/auth/login', { email: spent, password }, '203.0.113.60'),
        )
      ).status,
    ).toBe(200)
    expect(
      (
        await login(
          post('http://localhost/api/auth/login', { email: other, password }, '203.0.113.60'),
        )
      ).status,
    ).toBe(200)
  })

  it('applies the same per-account budget to the platform admin login', async () => {
    const email = uniqueEmail('platform')
    platformAdminIds.push(
      (
        await prisma.platformAdmin.create({
          data: { name: 'Platform attempts', email, passwordHash: await bcrypt.hash(password, 4) },
        })
      ).id,
    )

    for (let index = 0; index < HOURLY_LIMIT; index += 1) {
      const response = await platformLogin(
        post(
          'http://localhost/api/platform/login',
          { email, password: 'x' },
          `203.0.113.${index + 70}`,
        ),
      )
      expect(response.status).toBe(401)
    }

    const blocked = await platformLogin(
      post('http://localhost/api/platform/login', { email, password }, '198.51.100.98'),
    )
    expect(blocked.status).toBe(429)
    expectRetryAfterWithinTheHour(blocked)
    const body = await blocked.json()
    expect(body.error.code).toBe('RATE_LIMIT_EXCEEDED')
    expect(body.accessToken).toBeUndefined()
  })
})
