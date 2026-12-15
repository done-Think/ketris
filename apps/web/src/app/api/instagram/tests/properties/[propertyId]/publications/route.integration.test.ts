import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import { GET, POST } from '../../../../properties/[propertyId]/publications/route'
import { instagramRequest, setupInstagramApi } from '../../../fixtures/instagram-api'

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (await import('@/test/after-queue')).queueAfterTask,
}))

const api = setupInstagramApi()
const post = { caption: 'Apartment', imageUrls: ['/api/properties/media/photo.jpg'] }

function list(propertyId: string, token?: string) {
  return GET(instagramRequest(`/properties/${propertyId}/publications`, token), {
    params: Promise.resolve({ propertyId }),
  })
}

function queue(
  propertyId: string,
  token?: string,
  body: object = { ...post, requestId: randomUUID() },
) {
  return POST(
    instagramRequest(`/properties/${propertyId}/publications`, token, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ propertyId }) },
  )
}

async function expectPropertyNotFound(response: Response) {
  expect(response.status).toBe(404)
  expect((await response.json()).error.code).toBe('INSTAGRAM_PROPERTY_NOT_FOUND')
}

beforeEach(() => configureInstagramTestEnv())
afterEach(() => vi.unstubAllEnvs())

describe('/api/instagram/properties/{propertyId}/publications', () => {
  it('answers 401 without a valid access token', async () => {
    const propertyId = await api.createProperty(api.fixture.agent.user.id)
    expect((await list(propertyId)).status).toBe(401)
    expect((await queue(propertyId, 'not-a-token')).status).toBe(401)
  })

  it('answers 403 to a profile without Instagram access', async () => {
    const { agent, renter } = api.fixture
    const propertyId = await api.createProperty(agent.user.id)
    expect((await list(propertyId, renter.token)).status).toBe(403)
    expect((await queue(propertyId, renter.token)).status).toBe(403)
  })

  it('answers 400 to a publication without a valid requestId', async () => {
    const { agent } = api.fixture
    const propertyId = await api.createProperty(agent.user.id)
    for (const body of [post, { ...post, requestId: 'not-a-uuid' }]) {
      expect((await queue(propertyId, agent.token, body)).status).toBe(400)
    }
    expect(await (await list(propertyId, agent.token)).json()).toEqual({ publications: [] })
  })

  it('hides the property from another tenant', async () => {
    const { agent, outsider } = api.fixture
    const propertyId = await api.createProperty(agent.user.id)
    await expectPropertyNotFound(await list(propertyId, outsider.token))
    await expectPropertyNotFound(await queue(propertyId, outsider.token))
  })

  it('hides the property from an agent who is not responsible for it', async () => {
    const { agent, colleague } = api.fixture
    const propertyId = await api.createProperty(agent.user.id)
    await expectPropertyNotFound(await list(propertyId, colleague.token))
    await expectPropertyNotFound(await queue(propertyId, colleague.token))
  })

  it('lists the publications to the responsible agent and to the agency owner', async () => {
    const { agent, owner } = api.fixture
    const propertyId = await api.createProperty(agent.user.id)
    for (const actor of [agent, owner]) {
      const response = await list(propertyId, actor.token)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ publications: [] })
    }
  })
})
