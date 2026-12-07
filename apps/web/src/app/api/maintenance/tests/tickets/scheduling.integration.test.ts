import { describe, expect, it } from 'vitest'
import { GET as getTicket, PATCH } from '../../tickets/[id]/route'
import { GET } from '../../tickets/route'
import { setupMaintenanceIntegration } from '../fixtures/maintenance-api'

describe('/api/maintenance scheduling (database integration)', () => {
  const env = setupMaintenanceIntegration()
  const { request, context, create, action } = env
  it('stores appointment dates set by the agency team and returns them on renter lists', async () => {
    const id = await create(env.fixture.renter.token)
    const nextWeek = new Date()
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7)
    nextWeek.setUTCHours(14, 0, 0, 0)
    const scheduledAt = nextWeek.toISOString()
    expect(
      (await action(id, env.fixture.renter.token, { action: 'schedule', scheduledAt })).status,
    ).toBe(403)
    expect(
      (
        await PATCH(
          request(`tickets/${id}`, 'PATCH', env.fixture.admin.token, { scheduledAt }),
          context(id),
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await action(id, env.fixture.admin.token, {
          action: 'provider',
          provider: { name: 'Selected provider' },
        })
      ).status,
    ).toBe(200)
    for (const user of [env.fixture.renter, env.fixture.owner])
      expect((await action(id, user.token, { action: 'schedule', scheduledAt })).status).toBe(403)
    const yesterday = new Date(Date.now() - 86_400_000).toISOString()
    const past = await action(id, env.fixture.agent.token, {
      action: 'schedule',
      scheduledAt: yesterday,
    })
    expect(past.status).toBe(400)
    expect((await past.json()).error.issues).toContainEqual(
      expect.objectContaining({
        path: 'scheduledAt',
        message: 'Escolha uma data e um horário a partir de agora.',
      }),
    )
    expect(
      (
        await PATCH(
          request(`tickets/${id}`, 'PATCH', env.fixture.admin.token, { scheduledAt: yesterday }),
          context(id),
        )
      ).status,
    ).toBe(400)
    expect(
      (await action(id, env.fixture.agent.token, { action: 'schedule', scheduledAt })).status,
    ).toBe(200)
    expect(
      (await action(id, env.fixture.unrelated.token, { action: 'schedule', scheduledAt })).status,
    ).toBe(404)
    const updated = await PATCH(
      request(`tickets/${id}`, 'PATCH', env.fixture.admin.token, { scheduledAt }),
      context(id),
    )
    expect(updated.status).toBe(200)
    expect((await updated.json()).ticket.scheduledAt).toBe(scheduledAt)
    const list = await GET(request('tickets', 'GET', env.fixture.renter.token))
    expect((await list.json()).items).toContainEqual(expect.objectContaining({ id, scheduledAt }))
    expect(
      (
        await PATCH(
          request(`tickets/${id}`, 'PATCH', env.fixture.renter.token, { scheduledAt: null }),
          context(id),
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await PATCH(
          request(`tickets/${id}`, 'PATCH', env.fixture.admin.token, { scheduledAt: 'invalid' }),
          context(id),
        )
      ).status,
    ).toBe(400)
    const removed = await PATCH(
      request(`tickets/${id}`, 'PATCH', env.fixture.admin.token, { scheduledAt: null }),
      context(id),
    )
    expect((await removed.json()).ticket.scheduledAt).toBeNull()
    const detail = await getTicket(
      request(`tickets/${id}`, 'GET', env.fixture.renter.token),
      context(id),
    )
    expect((await detail.json()).ticket.activities).toContainEqual(
      expect.objectContaining({
        authorId: env.fixture.agent.id,
        type: 'EDIT',
        details: {
          before: { scheduledAt: null },
          after: { scheduledAt },
          provider: 'Selected provider',
        },
      }),
    )
  })
})
