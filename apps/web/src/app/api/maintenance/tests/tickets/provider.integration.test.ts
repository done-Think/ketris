import { prisma } from '@server/db/prisma'
import { describe, expect, it } from 'vitest'
import { setupMaintenanceIntegration } from '../fixtures/maintenance-api'

describe('/api/maintenance provider (database integration)', () => {
  const env = setupMaintenanceIntegration()
  const { create, action } = env
  it.each(['OPEN', 'IN_PROGRESS', 'AWAITING_CONFIRMATION', 'DISPUTED'] as const)(
    'lets the agency team define a provider in %s and preserves original data and history',
    async (status) => {
      const id = await create(env.fixture.admin.token)
      await prisma.maintenanceTicket.update({ where: { id }, data: { status } })
      const before = await prisma.maintenanceTicket.findUniqueOrThrow({ where: { id } })
      for (const user of [env.fixture.unrelated, env.other.renter]) {
        expect(
          (await action(id, user.token, { action: 'provider', provider: { name: 'Denied' } }))
            .status,
        ).toBe(404)
      }
      expect(
        (
          await action(id, env.fixture.admin.token, {
            action: 'provider',
            provider: { name: ' ' },
          })
        ).status,
      ).toBe(400)
      const provider = {
        name: 'Chosen provider',
        phone: '51999990000',
        email: 'provider@example.test',
        notes: 'Plumbing',
      }
      expect(
        (
          await action(id, env.fixture.admin.token, {
            action: 'provider',
            provider,
            title: 'Overwrite',
          })
        ).status,
      ).toBe(400)
      const response = await action(id, env.fixture.admin.token, { action: 'provider', provider })
      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.ticket).toMatchObject({
        provider,
        status,
        title: before.title,
        description: before.description,
        contractId: before.contractId,
        propertyId: before.propertyId,
      })
      const updated = await action(id, env.fixture.admin.token, {
        action: 'provider',
        provider: { ...provider, name: 'New provider' },
      })
      expect(updated.status).toBe(200)
      const ticket = (await updated.json()).ticket
      expect(ticket.activities).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'PROVIDER_CHANGED',
            authorId: env.fixture.admin.id,
            details: { before: null, after: { ...provider, id: body.ticket.provider.id } },
          }),
          expect.objectContaining({
            type: 'PROVIDER_CHANGED',
            authorId: env.fixture.admin.id,
            details: {
              before: { ...provider, id: body.ticket.provider.id },
              after: { ...provider, name: 'New provider', id: ticket.provider.id },
            },
          }),
        ]),
      )
    },
  )

  it.each(['OPEN', 'IN_PROGRESS', 'AWAITING_CONFIRMATION', 'DISPUTED'] as const)(
    'refuses the linked renter changing the provider in %s and keeps the team choice',
    async (status) => {
      const id = await create(env.fixture.renter.token)
      await action(id, env.fixture.admin.token, {
        action: 'provider',
        provider: { name: 'Team choice' },
      })
      await prisma.maintenanceTicket.update({ where: { id }, data: { status } })
      const response = await action(id, env.fixture.renter.token, {
        action: 'provider',
        provider: { name: 'Renter choice' },
      })
      expect(response.status).toBe(403)
      const row = await prisma.maintenanceTicket.findUniqueOrThrow({
        where: { id },
        include: { activities: true },
      })
      expect(row.providerName).toBe('Team choice')
      expect(
        row.activities.filter(
          (activity) =>
            activity.type === 'PROVIDER_CHANGED' && activity.authorId === env.fixture.renter.id,
        ),
      ).toHaveLength(0)
    },
  )

  it.each(['RESOLVED', 'CANCELED', 'CLOSED'] as const)(
    'blocks renter provider changes in %s',
    async (status) => {
      const id = await create()
      await prisma.maintenanceTicket.update({ where: { id }, data: { status } })
      expect(
        (
          await action(id, env.fixture.renter.token, {
            action: 'provider',
            provider: { name: 'Denied' },
          })
        ).status,
      ).toBe(409)
    },
  )

  it('blocks renter provider changes on archived and legacy tickets', async () => {
    const archived = await create()
    await prisma.maintenanceTicket.update({
      where: { id: archived },
      data: { deletedAt: new Date() },
    })
    const legacy = await create()
    await prisma.maintenanceTicket.update({ where: { id: legacy }, data: { contractId: null } })
    for (const id of [archived, legacy])
      expect(
        (
          await action(id, env.fixture.renter.token, {
            action: 'provider',
            provider: { name: 'Denied' },
          })
        ).status,
      ).toBe(404)
  })

  it('records provider replacement requests and approval snapshots', async () => {
    const id = await create()
    await action(id, env.fixture.admin.token, {
      action: 'provider',
      provider: { name: 'Old vendor' },
    })
    expect(
      (
        await action(id, env.fixture.owner.token, {
          action: 'provider',
          provider: { name: 'Denied' },
        })
      ).status,
    ).toBe(403)
    const response = await action(id, env.fixture.owner.token, {
      action: 'requestReplacement',
      reason: 'Unreliable',
    })
    const pending = (await response.json()).ticket.replacementRequests[0]
    expect(
      (
        await action(id, env.fixture.admin.token, {
          action: 'provider',
          provider: { name: 'Blocked while pending' },
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await action(id, env.fixture.admin.token, {
          action: 'rejectReplacement',
          requestId: pending.id,
          reason: ' ',
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await action(id, env.fixture.admin.token, {
          action: 'approveReplacement',
          requestId: pending.id,
          provider: { name: 'New vendor' },
        })
      ).status,
    ).toBe(200)
    const row = await prisma.maintenanceTicket.findUniqueOrThrow({
      where: { id },
      include: { activities: true, changeRequests: true },
    })
    expect(row.providerName).toBe('New vendor')
    expect(row.changeRequests[0].status).toBe('APPROVED')
    expect(row.activities.find((a) => a.type === 'CHANGE_DECIDED')?.details).toMatchObject({
      before: { name: 'Old vendor' },
      after: { name: 'New vendor' },
    })
  })

  it('reuses the catalog provider when the approval retypes it with another formatting', async () => {
    const other = await create()
    const first = await action(other, env.fixture.admin.token, {
      action: 'provider',
      provider: {
        name: 'João Encanador',
        phone: '(51) 99999-0000',
        email: 'Joao@Example.test',
        notes: 'Plumbing',
      },
    })
    const existing = (await first.json()).ticket.provider
    const id = await create()
    await action(id, env.fixture.admin.token, {
      action: 'provider',
      provider: { name: 'Old vendor' },
    })
    const request = await action(id, env.fixture.owner.token, {
      action: 'requestReplacement',
      reason: 'Unreliable',
    })
    const pending = (await request.json()).ticket.replacementRequests[0]
    const { tenantId } = await prisma.maintenanceTicket.findUniqueOrThrow({ where: { id } })
    const catalogSize = await prisma.maintenanceProvider.count({ where: { tenantId } })
    const response = await action(id, env.fixture.admin.token, {
      action: 'approveReplacement',
      requestId: pending.id,
      provider: { name: '  JOÃO   encanador ', phone: '51 999990000', email: 'joao@example.TEST' },
    })
    expect(response.status).toBe(200)
    expect((await response.json()).ticket.provider).toEqual(existing)
    expect(await prisma.maintenanceProvider.count({ where: { tenantId } })).toBe(catalogSize)
  })

  it('refuses approving the replacement with the provider being replaced', async () => {
    const id = await create()
    const defined = await action(id, env.fixture.admin.token, {
      action: 'provider',
      provider: { name: 'Maria Reparos', phone: '(51) 98888-1111', email: 'Maria@Example.test' },
    })
    const current = (await defined.json()).ticket.provider
    const request = await action(id, env.fixture.owner.token, {
      action: 'requestReplacement',
      reason: 'Unreliable',
    })
    const pending = (await request.json()).ticket.replacementRequests[0]
    for (const provider of [
      { id: current.id },
      { name: ' MARIA  reparos', phone: '51988881111', email: 'maria@example.TEST' },
    ]) {
      const response = await action(id, env.fixture.admin.token, {
        action: 'approveReplacement',
        requestId: pending.id,
        provider,
      })
      expect(response.status).toBe(409)
      expect((await response.json()).error).toMatchObject({
        code: 'MAINTENANCE_REPLACEMENT_SAME_PROVIDER',
        message: 'Escolha um prestador diferente do atual para aprovar a troca.',
      })
    }
    const row = await prisma.maintenanceTicket.findUniqueOrThrow({
      where: { id },
      include: { activities: true, changeRequests: true },
    })
    expect(row.providerId).toBe(current.id)
    expect(row.changeRequests.map((changeRequest) => changeRequest.status)).toEqual(['PENDING'])
    expect(row.activities.some((activity) => activity.type === 'CHANGE_DECIDED')).toBe(false)
    const approved = await action(id, env.fixture.admin.token, {
      action: 'approveReplacement',
      requestId: pending.id,
      provider: { name: 'Another vendor' },
    })
    expect(approved.status).toBe(200)
  })
})
