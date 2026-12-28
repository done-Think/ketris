import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { authContainer } from '../container'
import { requireBearerAuth } from '../require-bearer-auth'
import type { AuthenticatedUser } from '../types/authenticated-user'

type Role = 'OWNER' | 'AGENT' | 'RENTER'

const run = randomUUID()
const tenantIds: string[] = []

async function createAccount(
  label: string,
  tenant: { status: 'TRIAL' | 'ACTIVE'; trialEndsAt: Date | null; billingExempt?: boolean },
  roles: Role[],
): Promise<Record<Role, string>> {
  const created = await prisma.tenant.create({
    data: { name: `Trial ${label}`, slug: `trial-${label}-${run}`, ...tenant },
  })
  tenantIds.push(created.id)
  const tokens = {} as Record<Role, string>
  for (const role of roles) {
    const user = await prisma.user.create({
      data: {
        tenantId: created.id,
        name: `${role} ${label}`,
        email: `${role.toLowerCase()}-${label}-${run}@example.test`,
        passwordHash: 'unused',
        role,
        emailVerifiedAt: new Date(),
        membershipApprovedAt: new Date(),
      },
    })
    tokens[role] = await authContainer.tokenService.sign({
      ...user,
      tenantId: created.id,
    } as AuthenticatedUser)
  }
  return tokens
}

function call(token: string, method: string, path: string) {
  return requireBearerAuth(
    new NextRequest(`http://localhost${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
    }),
    authContainer.tokenService,
  )
}

describe('requireBearerAuth after the free trial (integration)', () => {
  let expired: Record<Role, string>
  let exempt: Record<Role, string>
  let active: Record<Role, string>

  beforeAll(async () => {
    const past = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
    expired = await createAccount('expired', { status: 'TRIAL', trialEndsAt: past }, [
      'OWNER',
      'AGENT',
      'RENTER',
    ])
    exempt = await createAccount(
      'exempt',
      { status: 'TRIAL', trialEndsAt: past, billingExempt: true },
      ['OWNER'],
    )
    active = await createAccount('active', { status: 'ACTIVE', trialEndsAt: past }, ['OWNER'])
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { tenantId: { in: tenantIds } } })
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
  })

  it.each(['OWNER', 'AGENT'] as const)(
    'refuses a change from the %s of an expired trial with TRIAL_EXPIRED',
    async (role) => {
      await expect(call(expired[role], 'POST', '/api/crm/contacts')).rejects.toMatchObject({
        status: 409,
        code: 'TRIAL_EXPIRED',
      })
    },
  )

  it('lets the owner of an expired trial read data and reach the plan', async () => {
    await expect(call(expired.OWNER, 'GET', '/api/properties')).resolves.toMatchObject({
      role: 'OWNER',
      tenantTrialExpired: true,
    })
    await expect(
      call(expired.OWNER, 'POST', '/api/tenants/current/subscription'),
    ).resolves.toMatchObject({ role: 'OWNER' })
  })

  it('refuses the blocked Face Check screen even for reading', async () => {
    await expect(call(expired.OWNER, 'GET', '/api/face_check/sessions')).rejects.toMatchObject({
      code: 'TRIAL_EXPIRED',
    })
  })

  it('never restricts the renter of an expired trial', async () => {
    await expect(call(expired.RENTER, 'POST', '/api/maintenance/tickets')).resolves.toMatchObject({
      role: 'RENTER',
    })
  })

  it.each([
    ['exempt', () => exempt.OWNER],
    ['active', () => active.OWNER],
  ])('keeps an %s account fully available', async (_label, token) => {
    await expect(call(token(), 'POST', '/api/crm/contacts')).resolves.toMatchObject({
      tenantTrialExpired: false,
    })
  })

  it('releases the account as soon as it becomes active, without a new login', async () => {
    const [tenantId] = tenantIds
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'ACTIVE', accessUntil: new Date('2999-01-01T00:00:00.000Z') },
    })

    await expect(call(expired.OWNER, 'POST', '/api/crm/contacts')).resolves.toMatchObject({
      tenantTrialExpired: false,
    })

    await prisma.tenant.update({ where: { id: tenantId }, data: { status: 'TRIAL' } })
  })
})
