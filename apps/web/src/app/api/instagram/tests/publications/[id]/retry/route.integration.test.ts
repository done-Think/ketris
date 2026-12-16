import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import { POST } from '../../../../publications/[id]/retry/route'
import { instagramRequest, setupInstagramApi } from '../../../fixtures/instagram-api'

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (await import('@/test/after-queue')).queueAfterTask,
}))

const api = setupInstagramApi()
type Actor = typeof api.fixture.agent

async function failedPublication(actor: Actor) {
  const propertyId = await api.createProperty(actor.user.id)
  const accountId = await api.connect(actor.user)
  const job = await api.repository.enqueue({
    tenantId: actor.user.tenantId,
    propertyId,
    requestedBy: actor.user.id,
    accountId,
    oauthUserId: accountId,
    connectionRevision: 'revision-1',
    dedupeKey: randomUUID(),
    requestId: randomUUID(),
    caption: 'Apartment',
    imageUrls: ['/api/properties/media/photo.jpg'],
  })
  await prisma.instagramPublication.update({
    where: { id: job.id },
    data: { status: 'FAILED', lastErrorCode: 'INSTAGRAM_PROVIDER_ERROR' },
  })
  return { id: job.id, propertyId }
}

function retry(id: string, token?: string, body: object = { requestId: randomUUID() }) {
  return POST(
    instagramRequest(`/publications/${id}/retry`, token, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  )
}

function statusOf(id: string) {
  return prisma.instagramPublication.findUniqueOrThrow({ where: { id } }).then((job) => job.status)
}

beforeEach(() => configureInstagramTestEnv())
afterEach(async () => {
  vi.unstubAllEnvs()
  await prisma.instagramConnection.deleteMany({
    where: { tenantId: { in: [api.fixture.tenant.id, api.fixture.foreign.id] } },
  })
})

describe('POST /api/instagram/publications/{id}/retry', () => {
  it('answers 401 without a valid access token and 403 to a profile without Instagram access', async () => {
    const { id } = await failedPublication(api.fixture.agent)
    expect((await retry(id)).status).toBe(401)
    expect((await retry(id, api.fixture.renter.token)).status).toBe(403)
    expect(await statusOf(id)).toBe('FAILED')
  })

  it('answers 400 without a valid requestId and keeps the publication failed', async () => {
    const { agent } = api.fixture
    const { id } = await failedPublication(agent)
    for (const body of [{}, { requestId: 'not-a-uuid' }]) {
      expect((await retry(id, agent.token, body)).status).toBe(400)
    }
    expect(await statusOf(id)).toBe('FAILED')
  })

  it('hides a publication requested by another user of the tenant or of another tenant', async () => {
    const { agent, owner, outsider } = api.fixture
    const { id } = await failedPublication(agent)
    for (const other of [owner, outsider]) {
      const response = await retry(id, other.token)
      expect(response.status).toBe(404)
      expect((await response.json()).error.code).toBe('INSTAGRAM_PUBLICATION_NOT_FOUND')
    }
    expect(await statusOf(id)).toBe('FAILED')
  })

  it('refuses the retry after the agent lost the property', async () => {
    const { agent, colleague } = api.fixture
    const { id, propertyId } = await failedPublication(agent)
    await prisma.property.update({
      where: { id: propertyId },
      data: { responsibleId: colleague.user.id },
    })

    const response = await retry(id, agent.token)
    expect(response.status).toBe(404)
    expect((await response.json()).error.code).toBe('INSTAGRAM_PROPERTY_NOT_FOUND')
    expect(await statusOf(id)).toBe('FAILED')
  })

  it('queues the failed publication again for the agent who requested it', async () => {
    const { agent } = api.fixture
    const { id } = await failedPublication(agent)

    const response = await retry(id, agent.token)
    expect(response.status).toBe(202)
    expect(await response.json()).toEqual({ queued: true })
    expect(await statusOf(id)).toBe('QUEUED')
  })
})
