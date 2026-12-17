import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { recordPropertyFieldHistory } from '@server/properties/infrastructure/record-property-history'
import { PATCH } from '../[id]/route'
import { GET as detail } from '../[id]/history/[eventId]/route'
import { setupPropertyHistoryIntegration } from './fixtures/property-history'

describe('property publication permissions and persisted history', () => {
  const integration = setupPropertyHistoryIntegration()
  const { user, request, context, eventContext, property, history } = integration
  let agency: string
  let manager: Awaited<ReturnType<typeof user>>
  let broker: Awaited<ReturnType<typeof user>>

  beforeAll(() => {
    ;({ agency, manager, broker } = integration.fixture)
  })

  it('records creation and every saved broker edit, including values, address and cover', async () => {
    const row = await property()
    const update = await PATCH(
      request(broker.token, 'PATCH', {
        title: 'New title',
        price: 420000,
        listing: { ...row.listing, negotiationConditions: ['ACCEPTS_FINANCING'] },
        address: { ...row.address, number: '2' },
        media: [
          {
            url: `/api/properties/media/properties/${agency}/new-cover.jpg`,
            type: 'photo',
            position: 0,
          },
          { url: row.media[0].url, type: 'photo', position: 1 },
        ],
      }),
      context(row.id),
    )
    expect(update.status).toBe(200)
    const page = await history(row.id)
    expect(page.pagination.total).toBe(2)
    expect(page.events[0]).toMatchObject({
      action: 'UPDATED',
      actorName: 'Ana Corretora',
      actorRole: 'AGENT',
    })
    expect(page.events[0]).not.toHaveProperty('changes')
    const event = await detail(request(manager.token), eventContext(row.id, page.events[0].id))
    expect(event.status).toBe(200)
    const data = (await event.json()).event
    expect(data.changes).toContainEqual({ field: 'price', before: 400000, after: 420000 })
    expect(data.changes).toContainEqual({
      field: 'listing.negotiationConditions',
      before: [],
      after: ['ACCEPTS_FINANCING'],
    })
    expect(
      data.changes.find((item: { field: string }) => item.field === 'address').after.number,
    ).toBe('2')
    expect(
      data.changes.find((item: { field: string }) => item.field === 'media').after[0].url,
    ).toContain('new-cover.jpg')
    const original = await prisma.propertyAuditEvent.findFirstOrThrow({
      where: { propertyId: row.id, action: 'CREATED' },
    })
    expect(original.actorName).toBe('Ana Corretora')
    expect(original.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'title', before: null, after: 'History house' }),
      ]),
    )
  })

  it('returns only one editor and its own fields for each selected event', async () => {
    const row = await property()
    expect(
      (await PATCH(request(broker.token, 'PATCH', { price: 430000 }), context(row.id))).status,
    ).toBe(200)
    expect(
      (
        await PATCH(
          request(manager.token, 'PATCH', { description: 'Description from management' }),
          context(row.id),
        )
      ).status,
    ).toBe(200)
    const events = (await history(row.id)).events.filter(
      (event: { action: string }) => event.action === 'UPDATED',
    )
    expect(events).toHaveLength(2)
    for (const summary of events) {
      const response = await detail(request(manager.token), eventContext(row.id, summary.id))
      expect(response.status).toBe(200)
      const event = (await response.json()).event
      expect(event.id).toBe(summary.id)
      expect(event.changes).toEqual(
        summary.actorName === 'Ana Corretora'
          ? [{ field: 'price', before: 400000, after: 430000 }]
          : [
              {
                field: 'description',
                before: 'Test property',
                after: 'Description from management',
              },
            ],
      )
      expect(event.actorName).toBe(summary.actorName)
    }
  })

  it('does not add an event for a no-op and records management edits too', async () => {
    const row = await property()
    expect(
      (await PATCH(request(broker.token, 'PATCH', { title: row.title }), context(row.id))).status,
    ).toBe(200)
    expect((await history(row.id)).pagination.total).toBe(1)
    expect(
      (
        await PATCH(
          request(manager.token, 'PATCH', { description: 'Manager description' }),
          context(row.id),
        )
      ).status,
    ).toBe(200)
    expect((await history(row.id)).events[0]).toMatchObject({
      actorName: 'Maria Gestora',
      action: 'UPDATED',
    })
  })

  it('serializes concurrent updates so the recorded previous value is the actual committed value', async () => {
    const row = await property()
    const responses = await Promise.all(
      [410000, 420000].map((price) =>
        PATCH(request(broker.token, 'PATCH', { price }), context(row.id)),
      ),
    )
    expect(responses.map((response) => response.status)).toEqual([200, 200])
    const records = await prisma.propertyAuditEvent.findMany({
      where: { propertyId: row.id, action: 'UPDATED' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    const values = records.map((record) =>
      JSON.parse(JSON.stringify(record.changes)).find(
        (change: { field: string }) => change.field === 'price',
      ),
    )
    expect(values[0].before).toBe(400000)
    expect(values[1].before).toBe(values[0].after)
    expect(Number((await prisma.property.findUniqueOrThrow({ where: { id: row.id } })).price)).toBe(
      values[1].after,
    )
  })

  it('rolls back a property mutation when persisting its audit event fails', async () => {
    const row = await property()
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.property.update({ where: { id: row.id }, data: { title: 'Must roll back' } })
        await recordPropertyFieldHistory(tx, {
          tenantId: agency,
          propertyId: 'missing-property',
          actorId: manager.id,
          action: 'UPDATED',
          changes: [{ field: 'title', before: row.title, after: 'Must roll back' }],
        })
      }),
    ).rejects.toThrow()
    expect((await prisma.property.findUniqueOrThrow({ where: { id: row.id } })).title).toBe(
      row.title,
    )
  })

  it('keeps the author name after an account is removed', async () => {
    const row = await property()
    const author = await user(agency, 'OWNER', 'Gestor removido')
    expect(
      (await PATCH(request(author.token, 'PATCH', { title: 'Author snapshot' }), context(row.id)))
        .status,
    ).toBe(200)
    await prisma.user.delete({ where: { id: author.id } })
    const page = await history(row.id)
    expect(page.events[0].actorName).toBe('Gestor removido')
    const saved = await prisma.propertyAuditEvent.findUniqueOrThrow({
      where: { id: page.events[0].id },
    })
    expect(saved.actorUserId).toBeNull()
    expect(saved.actorName).toBe('Gestor removido')
  })
})
