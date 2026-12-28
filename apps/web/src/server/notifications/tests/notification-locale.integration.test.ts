import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import type { Mailer } from '@server/shared/email/mailer.port'

import { NotificationService } from '../application/notification-service'
import { PrismaNotificationRepository } from '../infrastructure/prisma-notification.repository'

const run = randomUUID()
let tenantId: string
const userIds: Record<string, string> = {}

beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: `Locale ${run}`, slug: `notification-locale-${run}`, status: 'ACTIVE' },
  })
  tenantId = tenant.id
  for (const [label, locale] of [
    ['english', 'en-US'],
    ['spanish', 'es-ES'],
    ['unset', null],
  ] as const) {
    const user = await prisma.user.create({
      data: {
        tenantId,
        name: `User ${label}`,
        email: `${label}-${run}@example.test`,
        passwordHash: 'unused',
        role: 'AGENT',
        emailVerifiedAt: new Date(),
        membershipApprovedAt: new Date(),
        locale,
      },
    })
    userIds[label] = user.id
  }
})

afterAll(async () => {
  await prisma.userNotification.deleteMany({ where: { tenantId } })
  await prisma.user.deleteMany({ where: { tenantId } })
  await prisma.tenant.deleteMany({ where: { id: tenantId } })
})

describe('notification e-mail locale (integration)', () => {
  it('writes each e-mail in the locale stored on the recipient', async () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://app.ketris.test')
    const mailer = { send: vi.fn<Mailer['send']>(async () => undefined) }
    const failures = { report: vi.fn() }
    const service = new NotificationService(new PrismaNotificationRepository(), mailer, failures)

    await service.notify({
      tenantId,
      kind: 'PROPOSAL_RECEIVED',
      recipientIds: Object.values(userIds),
      params: { property: 'Casa', contact: 'Ana' },
      href: '/dashboard/proposals?proposalId=p1',
    })
    vi.unstubAllEnvs()

    expect(failures.report).not.toHaveBeenCalled()
    const subjects = Object.fromEntries(
      mailer.send.mock.calls.map(([email]) => [email.to.split('-')[0], email.subject]),
    )
    expect(subjects).toEqual({
      english: 'New proposal received',
      spanish: 'Nueva propuesta recibida',
      unset: 'Nova proposta recebida',
    })
  })
})
