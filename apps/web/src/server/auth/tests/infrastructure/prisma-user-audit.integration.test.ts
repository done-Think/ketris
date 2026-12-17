import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaUserRepository } from '../../infrastructure/prisma-user.repository'
import { userDeactivationHooks } from '@server/composition/user-deactivation-hooks'

const repository = new PrismaUserRepository(userDeactivationHooks)
let tenantId: string
let actorId: string
let platformId: string
beforeAll(async () => {
  const tenant = await prisma.tenant.create({
    data: { name: 'Auditoria Auth', slug: `audit-${randomUUID()}` },
  })
  tenantId = tenant.id
  const actor = await prisma.user.create({
    data: {
      tenantId,
      name: 'Gestão',
      email: `${randomUUID()}@example.test`,
      passwordHash: 'historical-test-only',
      role: 'OWNER',
    },
  })
  actorId = actor.id
  const admin = await prisma.platformAdmin.create({
    data: { name: 'Plataforma', email: `${randomUUID()}@example.test`, passwordHash: 'test-only' },
  })
  platformId = admin.id
})
afterAll(async () => {
  if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } })
  if (platformId) await prisma.platformAdmin.delete({ where: { id: platformId } })
})
const email = () => `${randomUUID()}@audit.example.test`
function input() {
  return {
    tenantId,
    name: 'Usuário',
    email: email(),
    passwordHash: 'original-password-hash',
    role: 'AGENT' as const,
    membershipApprovedAt: null,
  }
}

describe('transactional history of Auth users', () => {
  it('records creation, edit, approval and inactivation with the right actor and tenant', async () => {
    const actor = { kind: 'USER' as const, id: actorId }
    const user = await repository.create({ ...input(), auditActor: actor })
    await repository.update(user.id, {
      tenantId,
      name: 'Novo nome',
      phone: '(11) 99999-9999',
      auditActor: actor,
    })
    await repository.approveMembership(user.id, tenantId, actor)
    await repository.deactivate(user.id, tenantId, actor)
    const history = await prisma.userAuditEvent.findMany({
      where: { tenantId, userId: user.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    expect(history.map((entry) => entry.action)).toEqual([
      'CREATED',
      'UPDATED',
      'MEMBERSHIP_APPROVED',
      'DEACTIVATED',
    ])
    expect(
      history.every(
        (entry) =>
          entry.actorType === 'USER' &&
          entry.actorUserId === actorId &&
          entry.actorPlatformAdminId === null,
      ),
    ).toBe(true)
    expect(history[1].changedFields).toEqual(['name', 'phone'])
    expect((await repository.findById(user.id))?.active).toBe(false)
  })
  it('tells platform, self-signup and system apart and does not invent authorship for old accounts', async () => {
    const created = await repository.create({
      ...input(),
      auditActor: { kind: 'PLATFORM_ADMIN', id: platformId },
    })
    const entry = await prisma.userAuditEvent.findFirstOrThrow({ where: { userId: created.id } })
    expect(entry.actorType).toBe('PLATFORM_ADMIN')
    expect(entry.actorPlatformAdminId).toBe(platformId)
    expect(entry.actorUserId).toBeNull()
    const self = await repository.create({ ...input(), auditActor: { kind: 'SELF_REGISTRATION' } })
    expect(await prisma.userAuditEvent.findFirst({ where: { userId: self.id } })).toMatchObject({
      actorType: 'SELF_REGISTRATION',
      actorUserId: self.id,
    })
    const system = await repository.create(input())
    expect(await prisma.userAuditEvent.findFirst({ where: { userId: system.id } })).toMatchObject({
      actorType: 'SYSTEM',
      actorUserId: null,
      actorPlatformAdminId: null,
    })
    expect(await prisma.userAuditEvent.count({ where: { userId: actorId } })).toBe(0)
  })
  it('rolls back password, version and revocation when the author cannot be recorded', async () => {
    const user = await repository.create(input())
    const token = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tenantId,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60000),
      },
    })
    await expect(
      repository.update(user.id, {
        tenantId,
        passwordHash: 'changed-password-hash',
        auditActor: { kind: 'USER', id: 'missing-author' },
      }),
    ).rejects.toMatchObject({ code: 'P2003' })
    const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    expect(unchanged.passwordHash).toBe('original-password-hash')
    expect(unchanged.sessionVersion).toBe(0)
    expect(
      (await prisma.refreshToken.findUniqueOrThrow({ where: { id: token.id } })).revokedAt,
    ).toBeNull()
    expect(await prisma.userAuditEvent.count({ where: { userId: user.id } })).toBe(1)
  })
  it('leaves no orphan account if authorship fails and never persists a password/token in the event', async () => {
    const data = input()
    await expect(
      repository.create({ ...data, auditActor: { kind: 'PLATFORM_ADMIN', id: 'missing-admin' } }),
    ).rejects.toMatchObject({ code: 'P2003' })
    expect(await prisma.user.count({ where: { tenantId, email: data.email } })).toBe(0)
    const user = await repository.create(input())
    await repository.update(user.id, {
      tenantId,
      passwordHash: 'new-password-hash',
      auditActor: { kind: 'USER', id: actorId },
    })
    const history = await prisma.userAuditEvent.findMany({ where: { userId: user.id } })
    expect(history.some((entry) => entry.changedFields.includes('password'))).toBe(true)
    expect(JSON.stringify(history)).not.toContain('new-password-hash')
    expect(JSON.stringify(history)).not.toContain('original-password-hash')
  })
})
