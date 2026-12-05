import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { setupInteractionApi } from './fixtures/interaction-api'
import { POST as linkContact } from '../leads/[id]/contact/route'

// A broker the lead was shared with (LeadBrokerAccess) works the lead like its responsible one,
// and loses all of it once the access is revoked.
describe('CRM interactions and contact link on a shared lead', () => {
  const api = setupInteractionApi()
  const share = (leadId: string) =>
    prisma.leadBrokerAccess.create({
      data: {
        tenantId: api.fixture.tenant.id,
        leadId,
        userId: api.fixture.colleague.user.id,
      },
    })
  const unshare = (leadId: string) =>
    prisma.leadBrokerAccess.deleteMany({
      where: { leadId, userId: api.fixture.colleague.user.id },
    })
  const asColleague = () => api.fixture.colleague.token
  const link = (leadId: string, body: object, token = asColleague()) =>
    linkContact(api.request('POST', body, token), api.context(leadId))

  it('lets the shared broker start and list interactions, and loses access after the revoke', async () => {
    const record = await api.lead()
    expect((await api.history(record.lead.id, 'lead', asColleague())).status).toBe(404)
    expect(
      (
        await api.start(
          record.lead.id,
          { channel: 'PHONE', requestId: randomUUID() },
          asColleague(),
        )
      ).status,
    ).toBe(404)

    await share(record.lead.id)
    const started = await api.start(
      record.lead.id,
      { channel: 'PHONE', requestId: randomUUID() },
      asColleague(),
    )
    expect(started.status).toBe(200)
    const { interaction } = await started.json()
    const history = await api.history(record.lead.id, 'lead', asColleague())
    expect(history.status).toBe(200)
    expect((await history.json()).interactions.map((item: { id: string }) => item.id)).toContain(
      interaction.id,
    )

    await unshare(record.lead.id)
    expect((await api.history(record.lead.id, 'lead', asColleague())).status).toBe(404)
    expect(
      (
        await api.start(
          record.lead.id,
          { channel: 'EMAIL', requestId: randomUUID() },
          asColleague(),
        )
      ).status,
    ).toBe(404)
  })

  it('lets the shared broker link a contact, and loses access after the revoke', async () => {
    const record = await api.lead()
    const contact = {
      name: record.lead.name,
      email: `${randomUUID()}@shared.example.test`,
      phone: record.lead.phone,
      type: 'RENTER',
    }
    expect((await link(record.lead.id, { contact })).status).toBe(404)

    await share(record.lead.id)
    const linked = await link(record.lead.id, { contact })
    expect(linked.status).toBe(200)
    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: record.lead.id } })
    expect(saved.contactId).not.toBeNull()

    await unshare(record.lead.id)
    expect(
      (
        await link(record.lead.id, {
          contact: { ...contact, email: `${randomUUID()}@shared.example.test` },
        })
      ).status,
    ).toBe(404)
  })
})
