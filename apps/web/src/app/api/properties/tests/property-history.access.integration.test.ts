import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaPropertyRepository } from '@server/properties/infrastructure/prisma-property.repository'
import { PrismaUserRepository } from '@server/auth/infrastructure/prisma-user.repository'
import { PrismaTeamRepository } from '@server/team/infrastructure/prisma-team.repository'
import { userDeactivationHooks } from '@server/composition/user-deactivation-hooks'
import { PATCH, DELETE } from '../[id]/route'
import { POST as unpublish } from '../[id]/unpublish/route'
import { POST as publish } from '../[id]/publish/route'
import { GET as list } from '../[id]/history/route'
import { GET as detail } from '../[id]/history/[eventId]/route'
import { setupPropertyHistoryIntegration } from './fixtures/property-history'

describe('property publication permissions and persisted history', () => {
  const integration = setupPropertyHistoryIntegration()
  const { tokens, user, request, context, eventContext, property, history } = integration
  let agency: string
  let manager: Awaited<ReturnType<typeof user>>
  let broker: Awaited<ReturnType<typeof user>>
  let outsider: Awaited<ReturnType<typeof user>>
  let foreign: Awaited<ReturnType<typeof user>>
  let independentBroker: Awaited<ReturnType<typeof user>>

  beforeAll(() => {
    ;({ agency, manager, broker, outsider, foreign, independentBroker } = integration.fixture)
  })

  it('audits grants, additional broker edits and revocation without granting publication removal', async () => {
    const row = await property()
    const grant = await PATCH(
      request(manager.token, 'PATCH', { brokerIds: [outsider.id] }),
      context(row.id),
    )
    expect(grant.status).toBe(200)
    const page = await history(row.id, outsider.token)
    const grantedEvent = await detail(
      request(outsider.token),
      eventContext(row.id, page.events[0].id),
    )
    expect(grantedEvent.status).toBe(200)
    expect((await grantedEvent.json()).event.changes).toContainEqual({
      field: 'brokers',
      before: [],
      after: [{ id: outsider.id, name: 'Outro corretor' }],
    })
    expect(
      (
        await PATCH(
          request(outsider.token, 'PATCH', { title: 'Edited by assigned broker' }),
          context(row.id),
        )
      ).status,
    ).toBe(200)
    expect((await history(row.id)).events[0].actorName).toBe('Outro corretor')
    expect((await publish(request(manager.token, 'POST'), context(row.id))).status).toBe(200)
    expect((await unpublish(request(outsider.token, 'POST'), context(row.id))).status).toBe(403)
    expect((await DELETE(request(outsider.token, 'DELETE'), context(row.id))).status).toBe(403)
    expect(
      (await PATCH(request(manager.token, 'PATCH', { brokerIds: [] }), context(row.id))).status,
    ).toBe(200)
    expect((await list(request(outsider.token), context(row.id))).status).toBe(404)
    expect(
      (await detail(request(outsider.token), eventContext(row.id, page.events[0].id))).status,
    ).toBe(404)
    await expect(
      new PrismaPropertyRepository().update(
        agency,
        row.id,
        { title: 'Stale permission' },
        outsider.id,
      ),
    ).rejects.toThrow()
    await expect(
      new PrismaPropertyRepository().setStatus(agency, row.id, 'INACTIVE', null, outsider.id),
    ).rejects.toThrow()
    const latest = (await history(row.id)).events[0]
    const revoked = await detail(request(manager.token), eventContext(row.id, latest.id))
    expect((await revoked.json()).event.changes).toContainEqual({
      field: 'brokers',
      before: [{ id: outsider.id, name: 'Outro corretor' }],
      after: [],
    })
  })

  it('audits departure and never restores old grants on reactivation', async () => {
    const departing = await user(agency, 'AGENT', 'Departing broker')
    const row = await property()
    expect(
      (await PATCH(request(manager.token, 'PATCH', { brokerIds: [departing.id] }), context(row.id)))
        .status,
    ).toBe(200)
    await new PrismaUserRepository(userDeactivationHooks).deactivate(departing.id, agency, {
      kind: 'USER',
      id: manager.id,
    })
    expect(
      await prisma.propertyBrokerAccess.count({
        where: { propertyId: row.id, userId: departing.id },
      }),
    ).toBe(0)
    const page = await history(row.id)
    const event = await detail(request(manager.token), eventContext(row.id, page.events[0].id))
    expect((await event.json()).event.changes).toContainEqual({
      field: 'brokers',
      before: [{ id: departing.id, name: 'Departing broker' }],
      after: [],
    })
    const reactivated = await prisma.user.update({
      where: { id: departing.id },
      data: { active: true },
    })
    expect((await list(request(await tokens.sign(reactivated)), context(row.id))).status).toBe(404)
  })

  it('audits role-based revocation and keeps grants removed after a role change back', async () => {
    const member = await user(agency, 'AGENT', 'Changed role broker')
    const row = await property()
    expect(
      (await PATCH(request(manager.token, 'PATCH', { brokerIds: [member.id] }), context(row.id)))
        .status,
    ).toBe(200)
    const users = new PrismaUserRepository(userDeactivationHooks)
    await users.update(member.id, {
      tenantId: agency,
      role: 'PROPERTY_OWNER',
      auditActor: { kind: 'USER', id: manager.id },
    })
    const page = await history(row.id)
    const event = await detail(request(manager.token), eventContext(row.id, page.events[0].id))
    expect((await event.json()).event.changes).toContainEqual({
      field: 'brokers',
      before: [{ id: member.id, name: 'Changed role broker' }],
      after: [],
    })
    await users.update(member.id, {
      tenantId: agency,
      role: 'AGENT',
      auditActor: { kind: 'USER', id: manager.id },
    })
    const restored = await prisma.user.findUniqueOrThrow({ where: { id: member.id } })
    expect((await list(request(await tokens.sign(restored)), context(row.id))).status).toBe(404)
  })

  it('records only the grants when transferring an additional broker portfolio', async () => {
    const source = await user(agency, 'AGENT', 'Source broker')
    const target = await user(agency, 'AGENT', 'Target broker')
    const row = await property()
    expect(
      (await PATCH(request(manager.token, 'PATCH', { brokerIds: [source.id] }), context(row.id)))
        .status,
    ).toBe(200)
    await new PrismaTeamRepository().transfer({
      tenantId: agency,
      sourceId: source.id,
      destinationId: target.id,
      items: { properties: true, leads: false, opportunities: false, futureEvents: false },
      opportunityScope: 'open',
      reason: 'MANUAL',
      actor: { id: manager.id, name: 'Maria Gestora' },
      now: new Date(),
    })
    const page = await history(row.id, target.token)
    const event = await detail(request(manager.token), eventContext(row.id, page.events[0].id))
    const changes = (await event.json()).event.changes
    expect(changes).toEqual([
      {
        field: 'brokers',
        before: [{ id: source.id, name: 'Source broker' }],
        after: [{ id: target.id, name: 'Target broker' }],
      },
    ])
    expect((await prisma.property.findUniqueOrThrow({ where: { id: row.id } })).responsibleId).toBe(
      broker.id,
    )
    expect((await list(request(source.token), context(row.id))).status).toBe(404)
  })

  it('blocks unpublishing and inactivation for agency brokers while preserving manager authority', async () => {
    const row = await property()
    expect((await publish(request(manager.token, 'POST'), context(row.id))).status).toBe(200)
    const count = (await history(row.id)).pagination.total
    expect((await unpublish(request(broker.token, 'POST'), context(row.id))).status).toBe(403)
    expect((await DELETE(request(broker.token, 'DELETE'), context(row.id))).status).toBe(403)
    expect((await history(row.id)).pagination.total).toBe(count)
    expect((await prisma.property.findUniqueOrThrow({ where: { id: row.id } })).status).toBe(
      'PUBLISHED',
    )
    expect((await unpublish(request(manager.token, 'POST'), context(row.id))).status).toBe(200)
    expect((await history(row.id)).events[0]).toMatchObject({
      action: 'UNPUBLISHED',
      actorName: 'Maria Gestora',
    })
  })

  it('preserves independent broker permissions and isolates history from other tenants and brokers', async () => {
    const row = await property(independentBroker)
    expect((await publish(request(independentBroker.token, 'POST'), context(row.id))).status).toBe(
      200,
    )
    expect(
      (await unpublish(request(independentBroker.token, 'POST'), context(row.id))).status,
    ).toBe(200)
    const owned = await property()
    const eventId = (await history(owned.id)).events[0].id
    for (const actor of [outsider, foreign]) {
      expect((await list(request(actor.token), context(owned.id))).status).toBe(404)
      expect((await detail(request(actor.token), eventContext(owned.id, eventId))).status).toBe(404)
    }
    expect(
      (
        await detail(
          request(manager.token),
          eventContext(owned.id, (await history(row.id, independentBroker.token)).events[0].id),
        )
      ).status,
    ).toBe(404)
  })
})
