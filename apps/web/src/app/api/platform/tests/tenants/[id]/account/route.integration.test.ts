import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'
import { PrismaPlatformTenantRepository } from '@server/platform/infrastructure/prisma-platform-tenant.repository'

import { GET as listTenants } from '../../../../tenants/route'
import { PATCH } from '../../../../tenants/[id]/account/route'

describe('PATCH /api/platform/tenants/[id]/account (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string
  let tenantId: string

  beforeAll(async () => {
    const actor = await prisma.platformAdmin.create({
      data: {
        name: 'Ator Conta',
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

    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Conta', slug: `tenant-conta-${randomUUID()}` },
    })
    tenantId = tenant.id
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, ...extraTenantIds] } } })
    await prisma.platformAdmin.delete({ where: { id: actorId } })
    await prisma.$disconnect()
  })

  const extraTenantIds: string[] = []

  async function createTenant() {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Histórico', slug: `tenant-historico-${randomUUID()}` },
    })
    extraTenantIds.push(tenant.id)

    return tenant
  }

  function history(id: string) {
    return prisma.tenantStatusChange.findMany({
      where: { tenantId: id },
      orderBy: { changedAt: 'asc' },
      select: { fromStatus: true, toStatus: true, changedById: true },
    })
  }

  function patch(body: unknown, options: { id?: string; token?: string | null } = {}) {
    const id = options.id ?? tenantId
    const token = options.token === undefined ? actorToken : options.token

    return PATCH(
      new NextRequest(`http://localhost/api/platform/tenants/${id}/account`, {
        method: 'PATCH',
        body: JSON.stringify(body),
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
      }),
      { params: Promise.resolve({ id }) },
    )
  }

  it('creates tenants as an active agency by default', async () => {
    const response = await listTenants(
      new NextRequest('http://localhost/api/platform/tenants', {
        headers: { authorization: `Bearer ${actorToken}` },
      }),
    )
    const json = await response.json()

    expect(json.tenants.find((tenant: { id: string }) => tenant.id === tenantId)).toMatchObject({
      accountType: 'AGENCY',
      status: 'ACTIVE',
      canceledAt: null,
    })
  })

  it('returns 401 without a platform admin token', async () => {
    const response = await patch({ accountType: 'BROKER', status: 'ACTIVE' }, { token: null })

    expect(response.status).toBe(401)
  })

  it.each([
    { role: 'AGENT' as const, active: true, status: 403 },
    { role: 'ADMIN_AGENT' as const, active: true, status: 403 },
    { role: 'ADMIN' as const, active: false, status: 401 },
  ])(
    'returns $status for platform admin $role (active: $ativo) without saving anything',
    async ({ role, active, status }) => {
      const tenant = await createTenant()
      const admin = await prisma.platformAdmin.create({
        data: {
          name: 'Ator Sem Permissão',
          email: `ator-${randomUUID()}@ketris.dev`,
          passwordHash: 'x',
          role,
          active,
        },
      })
      // The token was issued while the admin still had access: the database decides.
      const token = await tokenService.sign({ ...admin, role: 'ADMIN', active: true })

      try {
        const response = await patch(
          { accountType: 'BROKER', status: 'CANCELED' },
          { id: tenant.id, token },
        )

        expect(response.status).toBe(status)
        expect(await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).toMatchObject({
          accountType: 'AGENCY',
          status: 'ACTIVE',
        })
        expect(await history(tenant.id)).toEqual([])
      } finally {
        await prisma.platformAdmin.delete({ where: { id: admin.id } })
      }
    },
  )

  it('returns 404 for an unknown tenant', async () => {
    const response = await patch(
      { accountType: 'BROKER', status: 'ACTIVE' },
      { id: 'tenant-inexistente' },
    )

    expect(response.status).toBe(404)
  })

  it.each([
    [{ accountType: 'GOLD', status: 'ACTIVE' }],
    [{ accountType: 'BROKER', status: 'PAUSED' }],
    [{ accountType: 'BROKER' }],
    [{ status: 'ACTIVE' }],
  ])('returns 400 for invalid data: %j', async (body) => {
    const response = await patch(body)

    expect(response.status).toBe(400)
  })

  it('saves the account type and status and records the change with who made it', async () => {
    const response = await patch({ accountType: 'INDIVIDUAL', status: 'TRIAL' })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.tenant).toMatchObject({
      id: tenantId,
      accountType: 'INDIVIDUAL',
      status: 'TRIAL',
      canceledAt: null,
    })
    expect(await history(tenantId)).toEqual([
      { fromStatus: 'ACTIVE', toStatus: 'TRIAL', changedById: actorId },
    ])
    const { trialEndsAt } = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    const days = ((trialEndsAt?.getTime() ?? 0) - Date.now()) / (24 * 60 * 60 * 1000)
    expect(days).toBeGreaterThan(6.9)
    expect(days).toBeLessThanOrEqual(7)
  })

  it('changing only the account type does not record a status change', async () => {
    const before = await history(tenantId)
    const trialEnds = async () =>
      (await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).trialEndsAt
    const trialEndsBefore = await trialEnds()
    const response = await patch({ accountType: 'AGENCY', status: 'TRIAL' })

    expect(response.status).toBe(200)
    expect(await history(tenantId)).toEqual(before)
    expect(await trialEnds()).toEqual(trialEndsBefore)
  })

  it('cancelling, reactivating and cancelling again stores the three changes', async () => {
    const tenant = await createTenant()
    const canceled = await (
      await patch({ accountType: 'BROKER', status: 'CANCELED' }, { id: tenant.id })
    ).json()

    expect(canceled.tenant.status).toBe('CANCELED')
    expect(new Date(canceled.tenant.canceledAt).getTime()).toBeGreaterThan(Date.now() - 60_000)

    const reactivated = await (
      await patch({ accountType: 'BROKER', status: 'ACTIVE' }, { id: tenant.id })
    ).json()
    expect(reactivated.tenant.canceledAt).toBeNull()

    const canceledAgain = await (
      await patch({ accountType: 'BROKER', status: 'CANCELED' }, { id: tenant.id })
    ).json()
    expect(new Date(canceledAgain.tenant.canceledAt).getTime()).toBeGreaterThan(
      new Date(canceled.tenant.canceledAt).getTime(),
    )

    // Reactivating cleared the displayed date but not the first cancellation.
    expect(await history(tenant.id)).toEqual([
      { fromStatus: 'ACTIVE', toStatus: 'CANCELED', changedById: actorId },
      { fromStatus: 'CANCELED', toStatus: 'ACTIVE', changedById: actorId },
      { fromStatus: 'ACTIVE', toStatus: 'CANCELED', changedById: actorId },
    ])
  })

  it('simultaneous status changes do not leave the history inconsistent', async () => {
    const tenant = await createTenant()
    const statuses = ['CANCELED', 'SUSPENDED', 'TRIAL', 'CANCELED', 'SUSPENDED', 'TRIAL']

    const responses = await Promise.all(
      statuses.map((status) => patch({ accountType: 'AGENCY', status }, { id: tenant.id })),
    )
    const bodies = await Promise.all(responses.map((response) => response.json()))

    for (const [index, response] of responses.entries()) {
      expect([200, 409]).toContain(response.status)
      if (response.status === 409) {
        expect(bodies[index].error.code).toBe('TENANT_ACCOUNT_CHANGED_CONCURRENTLY')
      }
    }

    const changes = await history(tenant.id)
    const current = await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })

    expect(changes.length).toBeGreaterThan(0)
    expect(changes[0].fromStatus).toBe('ACTIVE')
    for (let index = 1; index < changes.length; index += 1) {
      expect(changes[index].fromStatus).toBe(changes[index - 1].toStatus)
    }
    expect(changes[changes.length - 1].toStatus).toBe(current.status)
  })

  it('saves nothing when the read status has already changed (conflict)', async () => {
    const tenant = await createTenant()
    const repository = new PrismaPlatformTenantRepository()

    const result = await repository.updateAccount(
      tenant.id,
      { accountType: 'AGENCY', status: 'TRIAL', billingExempt: false },
      { accountType: 'BROKER', status: 'CANCELED', canceledAt: new Date(), billingExempt: false },
      { fromStatus: 'TRIAL', toStatus: 'CANCELED', changedAt: new Date(), changedById: actorId },
      null,
    )

    expect(result).toBeNull()
    expect(await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).toMatchObject({
      accountType: 'AGENCY',
      status: 'ACTIVE',
      canceledAt: null,
    })
    expect(await history(tenant.id)).toEqual([])
  })

  it('saves nothing when the exemption changed after the read (conflict)', async () => {
    const tenant = await createTenant()
    await prisma.tenant.update({ where: { id: tenant.id }, data: { billingExempt: true } })
    const repository = new PrismaPlatformTenantRepository()

    const result = await repository.updateAccount(
      tenant.id,
      { accountType: 'AGENCY', status: 'ACTIVE', billingExempt: false },
      { accountType: 'AGENCY', status: 'SUSPENDED', canceledAt: null, billingExempt: false },
      { fromStatus: 'ACTIVE', toStatus: 'SUSPENDED', changedAt: new Date(), changedById: actorId },
      null,
    )

    expect(result).toBeNull()
    expect(await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).toMatchObject({
      status: 'ACTIVE',
      billingExempt: true,
    })
    expect(await history(tenant.id)).toEqual([])
  })

  it('saves nothing when the read account type has already changed (conflict)', async () => {
    const tenant = await createTenant()
    const repository = new PrismaPlatformTenantRepository()

    const result = await repository.updateAccount(
      tenant.id,
      { accountType: 'BROKER', status: 'ACTIVE', billingExempt: false },
      { accountType: 'INDIVIDUAL', status: 'ACTIVE', canceledAt: null, billingExempt: false },
      null,
      null,
    )

    expect(result).toBeNull()
    expect(await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).toMatchObject({
      accountType: 'AGENCY',
    })
  })

  it('reads only the history that the monthly churn needs', async () => {
    const tenant = await createTenant()
    const repository = new PrismaPlatformTenantRepository()
    const change = (fromStatus: string, toStatus: string, changedAt: string) => ({
      tenantId: tenant.id,
      fromStatus: fromStatus as 'ACTIVE',
      toStatus: toStatus as 'ACTIVE',
      changedAt: new Date(changedAt),
    })
    await prisma.tenantStatusChange.createMany({
      data: [
        change('ACTIVE', 'SUSPENDED', '2026-07-10T12:00:00.000Z'),
        change('SUSPENDED', 'ACTIVE', '2026-08-10T12:00:00.000Z'),
        change('ACTIVE', 'CANCELED', '2026-09-05T12:00:00.000Z'),
        change('CANCELED', 'ACTIVE', '2026-09-20T12:00:00.000Z'),
      ],
    })

    const changes = await repository.findStatusChanges(new Date('2026-09-01T03:00:00.000Z'))

    // The last change before the month (to rebuild its status at the 1st) and the month's ones.
    expect(changes.filter((item) => item.tenantId === tenant.id)).toEqual([
      change('SUSPENDED', 'ACTIVE', '2026-08-10T12:00:00.000Z'),
      change('ACTIVE', 'CANCELED', '2026-09-05T12:00:00.000Z'),
      change('CANCELED', 'ACTIVE', '2026-09-20T12:00:00.000Z'),
    ])
  })

  it('keeps the history when the platform admin is removed and deletes it together with the tenant', async () => {
    const tenant = await createTenant()
    const otherAdmin = await prisma.platformAdmin.create({
      data: { name: 'Ator Removido', email: `ator-${randomUUID()}@ketris.dev`, passwordHash: 'x' },
    })
    const otherToken = await tokenService.sign({
      id: otherAdmin.id,
      name: otherAdmin.name,
      email: otherAdmin.email,
      role: 'ADMIN',
      active: true,
    })

    await patch(
      { accountType: 'AGENCY', status: 'SUSPENDED' },
      { id: tenant.id, token: otherToken },
    )
    await prisma.platformAdmin.delete({ where: { id: otherAdmin.id } })

    expect(await history(tenant.id)).toEqual([
      { fromStatus: 'ACTIVE', toStatus: 'SUSPENDED', changedById: null },
    ])

    await prisma.tenant.delete({ where: { id: tenant.id } })
    expect(await prisma.tenantStatusChange.count({ where: { tenantId: tenant.id } })).toBe(0)
  })

  it('marks an account as billing exempt, records who did it and keeps it when the field is left out', async () => {
    const tenant = await createTenant()

    const response = await patch(
      { accountType: 'AGENCY', status: 'ACTIVE', billingExempt: true },
      { id: tenant.id },
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.tenant).toMatchObject({ id: tenant.id, billingExempt: true })
    const marked = await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })
    expect(marked).toMatchObject({ billingExempt: true, billingExemptChangedById: actorId })
    expect(marked.billingExemptChangedAt).toBeInstanceOf(Date)
    expect(await history(tenant.id)).toEqual([])

    const kept = await patch({ accountType: 'BROKER', status: 'ACTIVE' }, { id: tenant.id })

    expect(kept.status).toBe(200)
    expect(await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).toMatchObject({
      accountType: 'BROKER',
      billingExempt: true,
      billingExemptChangedAt: marked.billingExemptChangedAt,
    })
  })

  it.each(['SUSPENDED', 'BLOCKED'] as const)(
    'refuses to set an exempt account to %s and saves nothing',
    async (status) => {
      const tenant = await createTenant()
      await prisma.tenant.update({ where: { id: tenant.id }, data: { billingExempt: true } })

      const response = await patch({ accountType: 'AGENCY', status }, { id: tenant.id })

      expect(response.status).toBe(409)
      expect((await response.json()).error.code).toBe('TENANT_BILLING_EXEMPT_STATUS_CONFLICT')
      expect(await prisma.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).toMatchObject({
        status: 'ACTIVE',
        billingExempt: true,
      })
      expect(await history(tenant.id)).toEqual([])
    },
  )

  it('does not calculate a monthly fee for an exempt account', async () => {
    const tenant = await createTenant()
    await prisma.tenant.update({ where: { id: tenant.id }, data: { billingExempt: true } })

    const response = await listTenants(
      new NextRequest(`http://localhost/api/platform/tenants?q=${tenant.slug}`, {
        headers: { authorization: `Bearer ${actorToken}` },
      }),
    )
    const json = await response.json()

    expect(json.tenants).toEqual([
      expect.objectContaining({ id: tenant.id, billingExempt: true, monthlyCharge: null }),
    ])
  })
})

describe('GET /api/platform/tenants monthly fee (integration)', () => {
  const tokenService = new JosePlatformTokenService()
  let actorId: string
  let actorToken: string
  let tenantId: string

  beforeAll(async () => {
    const actor = await prisma.platformAdmin.create({
      data: {
        name: 'Ator Mensalidade',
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
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Corretor Mensalidade',
        slug: `corretor-mensalidade-${randomUUID()}`,
        accountType: 'BROKER',
      },
    })
    tenantId = tenant.id
    const owner = await prisma.user.create({
      data: {
        tenantId,
        name: 'Responsável',
        email: `responsavel-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })
    // 12 properties count toward the plan; the inactive one does not.
    const statuses = [...Array<'PUBLISHED'>(12).fill('PUBLISHED'), 'INACTIVE' as const]
    for (const [index, status] of statuses.entries()) {
      await prisma.property.create({
        data: {
          tenantId,
          responsibleId: owner.id,
          title: `Imóvel ${index}`,
          purpose: 'SALE',
          type: 'HOUSE',
          price: 1000,
          status,
        },
      })
    }
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined)
    await prisma.platformAdmin.delete({ where: { id: actorId } })
  })

  it('calculates the monthly fee from the account type plan and the properties over the limit', async () => {
    const plan = await prisma.platformPlan.findUniqueOrThrow({ where: { accountType: 'BROKER' } })
    const response = await listTenants(
      new NextRequest('http://localhost/api/platform/tenants', {
        headers: { authorization: `Bearer ${actorToken}` },
      }),
    )
    const json = await response.json()
    const extraUnits = Math.max(0, 12 - plan.includedUnits)

    expect(
      json.tenants.find((tenant: { id: string }) => tenant.id === tenantId).monthlyCharge,
    ).toEqual({
      usageUnit: 'PROPERTIES',
      usage: 12,
      includedUnits: plan.includedUnits,
      extraUnits,
      basePrice: plan.monthlyPrice.toNumber(),
      extraAmount: Math.round(extraUnits * plan.extraUnitPrice.toNumber() * 100) / 100,
      total:
        Math.round(
          (plan.monthlyPrice.toNumber() + extraUnits * plan.extraUnitPrice.toNumber()) * 100,
        ) / 100,
    })
  })

  it('does not calculate a monthly fee for the renters system tenant', async () => {
    const response = await listTenants(
      new NextRequest('http://localhost/api/platform/tenants', {
        headers: { authorization: `Bearer ${actorToken}` },
      }),
    )
    const json = await response.json()
    const renters = json.tenants.find((tenant: { slug: string }) => tenant.slug === 'locatarios')

    if (renters) expect(renters.monthlyCharge).toBeNull()
  })
})
