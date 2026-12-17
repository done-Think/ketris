import { NextRequest } from 'next/server'
import { beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { DELETE, GET, PATCH } from '../../[id]/route'
import { POST as publish } from '../../[id]/publish/route'
import { POST as unpublish } from '../../[id]/unpublish/route'
import { setupPropertyDetailIntegration } from '../fixtures/property-detail-route'

describe('/api/properties/{id} (integration)', () => {
  const integration = setupPropertyDetailIntegration()
  let actorToken: string
  let otherAgentToken: string
  let adminToken: string
  let ownedByActorPropertyId: string

  beforeAll(() => {
    ;({ actorToken, otherAgentToken, adminToken, ownedByActorPropertyId } = integration.fixture)
  })

  function buildRequest(
    method: string,
    id: string,
    body?: unknown,
    token = actorToken,
  ): NextRequest {
    return new NextRequest(`http://localhost/api/properties/${id}`, {
      method,
      ...(body ? { body: JSON.stringify(body) } : {}),
      headers: {
        'Content-Type': 'application/json',
        authorization: `Bearer ${token}`,
      },
    })
  }

  function context(id: string) {
    return { params: Promise.resolve({ id }) }
  }

  describe('permissions: owner, agency admin and another broker', () => {
    it('returns 404 when another broker of the same agency tries to view the property', async () => {
      const response = await GET(
        buildRequest('GET', ownedByActorPropertyId, undefined, otherAgentToken),
        context(ownedByActorPropertyId),
      )

      expect(response.status).toBe(404)
    })

    it('lets the agency admin view the property of another broker', async () => {
      const response = await GET(
        buildRequest('GET', ownedByActorPropertyId, undefined, adminToken),
        context(ownedByActorPropertyId),
      )
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.property.id).toBe(ownedByActorPropertyId)
    })

    it('returns 404 when another broker of the same agency tries to edit the property', async () => {
      const response = await PATCH(
        buildRequest(
          'PATCH',
          ownedByActorPropertyId,
          { title: 'Tentativa indevida' },
          otherAgentToken,
        ),
        context(ownedByActorPropertyId),
      )

      expect(response.status).toBe(404)
    })

    it('lets the agency admin edit the property of another broker', async () => {
      const response = await PATCH(
        buildRequest('PATCH', ownedByActorPropertyId, { title: 'Editado pelo admin' }, adminToken),
        context(ownedByActorPropertyId),
      )
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.property.title).toBe('Editado pelo admin')
    })

    it('returns 404 when another broker of the same agency tries to publish the property', async () => {
      const response = await publish(
        buildRequest('POST', ownedByActorPropertyId, undefined, otherAgentToken),
        context(ownedByActorPropertyId),
      )

      expect(response.status).toBe(404)
    })

    it('lets the agency admin publish the property of another broker', async () => {
      const response = await publish(
        buildRequest('POST', ownedByActorPropertyId, undefined, adminToken),
        context(ownedByActorPropertyId),
      )
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.property.status).toBe('PUBLISHED')
    })

    it('returns 404 when another broker of the same agency tries to unpublish the property', async () => {
      const response = await unpublish(
        buildRequest('POST', ownedByActorPropertyId, undefined, otherAgentToken),
        context(ownedByActorPropertyId),
      )

      expect(response.status).toBe(404)
    })

    it('returns 404 when another broker of the same agency tries to delete the property', async () => {
      const response = await DELETE(
        buildRequest('DELETE', ownedByActorPropertyId, undefined, otherAgentToken),
        context(ownedByActorPropertyId),
      )

      expect(response.status).toBe(404)
    })

    it('prevents the responsible broker from inactivating the published agency property', async () => {
      const beforeInactivation = await prisma.property.findUniqueOrThrow({
        where: { id: ownedByActorPropertyId },
      })
      const response = await DELETE(
        buildRequest('DELETE', ownedByActorPropertyId, undefined, actorToken),
        context(ownedByActorPropertyId),
      )

      expect(response.status).toBe(403)
      expect((await response.json()).error.code).toBe('PROPERTY_PUBLICATION_FORBIDDEN')

      const afterDelete = await prisma.property.findUnique({
        where: { id: ownedByActorPropertyId },
      })
      expect(afterDelete?.status).toBe(beforeInactivation.status)
      expect(afterDelete?.updatedAt).toEqual(beforeInactivation.updatedAt)
      expect(afterDelete?.publishedAt).toEqual(beforeInactivation.publishedAt)
      expect(afterDelete?.createdAt).toEqual(beforeInactivation.createdAt)
    })
  })
})
