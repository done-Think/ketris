import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'
import { RENTER_TENANT_SLUG } from '@shared/contracts/platform/system-tenants'

import { POST as createTenantAdmin } from '../tenants/[id]/admins/route'
import { PATCH as updateAccount } from '../tenants/[id]/account/route'

describe('the renters system tenant is protected (DTK-364)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string
  let systemTenantId: string
  let createdSystemTenant = false
  let agencyId: string

  beforeAll(async () => {
    const actor = await prisma.platformAdmin.create({
      data: {
        name: 'Ator Sistema',
        email: `ator-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
      },
    })
    actorId = actor.id
    actorToken = await tokenService.sign({
      id: actor.id,
      name: actor.name,
      email: actor.email,
      role: 'ADMIN',
      active: true,
    })
    const existing = await prisma.tenant.findUnique({ where: { slug: RENTER_TENANT_SLUG } })
    if (existing) {
      systemTenantId = existing.id
      await prisma.tenant.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE', accountType: 'AGENCY' },
      })
    } else {
      createdSystemTenant = true
      systemTenantId = (
        await prisma.tenant.create({
          data: { name: 'Locatários', slug: RENTER_TENANT_SLUG, status: 'ACTIVE' },
        })
      ).id
    }
    agencyId = (
      await prisma.tenant.create({
        data: { name: 'Imobiliária Comum', slug: `comum-${randomUUID()}`, status: 'ACTIVE' },
      })
    ).id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: agencyId } })
    if (createdSystemTenant) await prisma.tenant.delete({ where: { id: systemTenantId } })
    await prisma.platformAdmin.delete({ where: { id: actorId } })
    await prisma.$disconnect()
  })

  function patchAccount(tenantId: string, body: unknown) {
    return updateAccount(
      new NextRequest(`http://localhost/api/platform/tenants/${tenantId}/account`, {
        method: 'PATCH',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${actorToken}` },
      }),
      { params: Promise.resolve({ id: tenantId }) },
    )
  }

  function postAdmin(tenantId: string, email: string) {
    return createTenantAdmin(
      new NextRequest(`http://localhost/api/platform/tenants/${tenantId}/admins`, {
        method: 'POST',
        body: JSON.stringify({ name: 'Dono', email, password: 'senha-longa-123' }),
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${actorToken}` },
      }),
      { params: Promise.resolve({ id: tenantId }) },
    )
  }

  it.each([
    ['suspending', { accountType: 'AGENCY', status: 'SUSPENDED' }],
    ['cancelling', { accountType: 'AGENCY', status: 'CANCELED' }],
    ['changing the account type', { accountType: 'INDIVIDUAL', status: 'ACTIVE' }],
  ])('refuses %s with 409 and the tenant stays the same', async (_label, body) => {
    const response = await patchAccount(systemTenantId, body)

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('SYSTEM_TENANT_PROTECTED')
    expect(await prisma.tenant.findUnique({ where: { id: systemTenantId } })).toMatchObject({
      status: 'ACTIVE',
      accountType: 'AGENCY',
      canceledAt: null,
    })
    expect(await prisma.tenantStatusChange.count({ where: { tenantId: systemTenantId } })).toBe(0)
  })

  it('refuses to create an admin in the system tenant with 409 and does not create an OWNER', async () => {
    const email = `dono-${randomUUID()}@ketris.dev`

    const response = await postAdmin(systemTenantId, email)

    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('SYSTEM_TENANT_PROTECTED')
    expect(await prisma.user.count({ where: { tenantId: systemTenantId, role: 'OWNER' } })).toBe(0)
    expect(await prisma.user.count({ where: { email } })).toBe(0)
  })

  it('still allows the same actions in a regular agency', async () => {
    const suspended = await patchAccount(agencyId, { accountType: 'AGENCY', status: 'SUSPENDED' })
    expect(suspended.status).toBe(200)

    const email = `dono-${randomUUID()}@ketris.dev`
    const created = await postAdmin(agencyId, email)
    expect(created.status).toBe(201)
    await prisma.user.deleteMany({ where: { email } })
  })
})
