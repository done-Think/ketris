import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'
import type { PlatformAdminRole } from '@server/platform/types/platform-admin'

import { GET as getAdmins } from '../admins/route'
import { GET as getAdmin } from '../admins/[id]/route'
import { GET as getFinance } from '../finance/route'
import { GET as getOverview } from '../overview/route'
import { GET as getPlans } from '../plans/route'
import { GET as getHealth } from '../system/health/route'
import { GET as getTenants } from '../tenants/route'
import { GET as getTenant } from '../tenants/[id]/route'
import { GET as getTenantInvoices } from '../tenants/[id]/invoices/route'
import { GET as getTenantUsers } from '../tenants/[id]/users/route'

type Handler = (
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => Promise<Response>

describe('platform GET routes revalidate the admin in the database (DTK-290)', () => {
  const tokenService = new JosePlatformTokenService()
  const adminIds: string[] = []
  let tenantId: string
  let targetAdminId: string

  async function createAdmin(role: PlatformAdminRole, active = true) {
    const admin = await prisma.platformAdmin.create({
      data: {
        name: `Leitura ${role}`,
        email: `leitura-${role.toLowerCase()}-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role,
        active,
      },
    })
    adminIds.push(admin.id)
    const token = await tokenService.sign({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role,
      active: true,
    })
    return { admin, token }
  }

  beforeAll(async () => {
    tenantId = (
      await prisma.tenant.create({
        data: { name: 'Tenant Leitura', slug: `leitura-${randomUUID()}` },
      })
    ).id
    targetAdminId = (await createAdmin('AGENT')).admin.id
  })

  afterAll(async () => {
    await prisma.tenant.delete({ where: { id: tenantId } })
    await prisma.platformAdmin.deleteMany({ where: { id: { in: adminIds } } })
    await prisma.$disconnect()
  })

  const operationalReads: [string, Handler][] = [
    ['/plans', (request) => getPlans(request)],
    ['/tenants', (request) => getTenants(request)],
    ['/tenants/{id}', (request, context) => getTenant(request, context)],
    ['/overview', (request) => getOverview(request)],
    ['/system/health', (request) => getHealth(request)],
  ]
  const sensitiveReads: [string, Handler][] = [
    ['/finance', (request) => getFinance(request)],
    ['/tenants/{id}/users', (request, context) => getTenantUsers(request, context)],
    ['/tenants/{id}/invoices', (request, context) => getTenantInvoices(request, context)],
    ['/admins', (request) => getAdmins(request)],
    ['/admins/{id}', (request, context) => getAdmin(request, context)],
  ]
  const allReads = [...operationalReads, ...sensitiveReads]

  function call(handler: Handler, path: string, token: string | null) {
    const resolved = path.replace('{id}', path.startsWith('/admins') ? targetAdminId : tenantId)
    const request = new NextRequest(`http://localhost/api/platform${resolved}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
    const id = path.startsWith('/admins') ? targetAdminId : tenantId
    return handler(request, { params: Promise.resolve({ id }) })
  }

  it.each(allReads)('%s without a token responds 401', async (path, handler) => {
    expect((await call(handler, path, null)).status).toBe(401)
  })

  it.each(allReads)(
    '%s with an admin deactivated after login responds 401',
    async (path, handler) => {
      const { admin, token } = await createAdmin('ADMIN')
      expect((await call(handler, path, token)).status).not.toBe(401)

      await prisma.platformAdmin.update({ where: { id: admin.id }, data: { active: false } })

      expect((await call(handler, path, token)).status).toBe(401)
    },
  )

  it.each(allReads)('%s with a token of a removed admin responds 401', async (path, handler) => {
    const { admin, token } = await createAdmin('ADMIN')
    await prisma.platformAdmin.delete({ where: { id: admin.id } })

    expect((await call(handler, path, token)).status).toBe(401)
  })

  it.each(operationalReads)('%s is readable by any active role', async (path, handler) => {
    for (const role of ['ADMIN', 'ADMIN_AGENT', 'AGENT'] as const) {
      const { token } = await createAdmin(role)
      expect((await call(handler, path, token)).status, `${role} em ${path}`).toBe(200)
    }
  })

  it.each(sensitiveReads)(
    '%s responds 403 to the AGENT role and 200 to the others',
    async (path, handler) => {
      const agent = await createAdmin('AGENT')
      expect((await call(handler, path, agent.token)).status).toBe(403)

      for (const role of ['ADMIN', 'ADMIN_AGENT'] as const) {
        const { token } = await createAdmin(role)
        expect((await call(handler, path, token)).status, `${role} em ${path}`).toBe(200)
      }
    },
  )

  it('a demoted admin loses access to sensitive reads immediately', async () => {
    const { admin, token } = await createAdmin('ADMIN_AGENT')
    expect((await call(getFinance as Handler, '/finance', token)).status).toBe(200)

    await prisma.platformAdmin.update({ where: { id: admin.id }, data: { role: 'AGENT' } })

    expect((await call(getFinance as Handler, '/finance', token)).status).toBe(403)
  })
})
