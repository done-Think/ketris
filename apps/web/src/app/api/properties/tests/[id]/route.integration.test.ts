import { NextRequest } from 'next/server'
import { beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { propertyResponsibleId } from '@server/shared/tests/fixtures/property-responsible'

import { DELETE, GET, PATCH } from '../../[id]/route'
import { POST as publish } from '../../[id]/publish/route'
import { POST as unpublish } from '../../[id]/unpublish/route'
import { setupPropertyDetailIntegration } from '../fixtures/property-detail-route'

describe('/api/properties/{id} (integration)', () => {
  const integration = setupPropertyDetailIntegration()
  let tenantId: string
  let actorId: string
  let actorToken: string
  let adminToken: string
  let completePropertyId: string
  let incompletePropertyId: string
  let otherTenantPropertyId: string

  beforeAll(() => {
    ;({
      tenantId,
      actorId,
      actorToken,
      adminToken,
      completePropertyId,
      incompletePropertyId,
      otherTenantPropertyId,
    } = integration.fixture)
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

  it('reads a property within the actor tenant', async () => {
    const response = await GET(buildRequest('GET', completePropertyId), context(completePropertyId))
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.property.id).toBe(completePropertyId)
    expect(json.property.tenantId).toBe(tenantId)
  })

  it('returns 404 for a property of another tenant', async () => {
    const response = await GET(
      buildRequest('GET', otherTenantPropertyId),
      context(otherTenantPropertyId),
    )
    const json = await response.json()

    expect(response.status).toBe(404)
    expect(json.error.code).toBe('NOT_FOUND')
  })

  it('updates a property of the actor tenant', async () => {
    const response = await PATCH(
      buildRequest('PATCH', completePropertyId, { title: 'Casa atualizada' }),
      context(completePropertyId),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.property.title).toBe('Casa atualizada')
  })

  it('preserves media IDs and dates when reordering, updating and removing items', async () => {
    const original = await prisma.propertyMedia.findFirstOrThrow({
      where: { propertyId: completePropertyId },
    })
    const addedUrl = `/api/properties/media/properties/${tenantId}/new-property-photo.jpg`
    const response = await PATCH(
      buildRequest('PATCH', completePropertyId, {
        media: [
          { url: addedUrl, type: 'photo', position: 0 },
          { url: original.url, type: 'floorPlan', position: 1 },
        ],
      }),
      context(completePropertyId),
    )
    expect(response.status).toBe(200)
    const retained = await prisma.propertyMedia.findUniqueOrThrow({ where: { id: original.id } })
    expect(retained.createdAt).toEqual(original.createdAt)
    expect(retained.type).toBe('FLOOR_PLAN')
    expect(retained.position).toBe(1)
    const added = await prisma.propertyMedia.findFirstOrThrow({
      where: { propertyId: completePropertyId, url: addedUrl },
    })
    expect(added.id).not.toBe(original.id)

    const media = [{ url: original.url, type: 'photo', position: 0 }]
    expect(
      (
        await PATCH(
          buildRequest('PATCH', completePropertyId, { media: media }),
          context(completePropertyId),
        )
      ).status,
    ).toBe(200)
    expect(await prisma.propertyMedia.findUnique({ where: { id: added.id } })).toBeNull()
    const remaining = await prisma.propertyMedia.findUniqueOrThrow({ where: { id: original.id } })
    expect(remaining.createdAt).toEqual(original.createdAt)
    expect(
      (
        await PATCH(
          buildRequest('PATCH', completePropertyId, { media: media }),
          context(completePropertyId),
        )
      ).status,
    ).toBe(200)
    expect(
      (await prisma.propertyMedia.findUniqueOrThrow({ where: { id: original.id } })).updatedAt,
    ).toEqual(remaining.updatedAt)
  })

  it('publishes a complete property', async () => {
    const response = await publish(
      buildRequest('POST', completePropertyId),
      context(completePropertyId),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.property.status).toBe('PUBLISHED')
    expect(json.property.publishedAt).toBeTruthy()
  })

  it('blocks the publication of an incomplete property', async () => {
    const response = await publish(
      buildRequest('POST', incompletePropertyId),
      context(incompletePropertyId),
    )
    const json = await response.json()

    expect(response.status).toBe(400)
    expect(json.error.code).toBe('PROPERTY_PUBLISH_VALIDATION_ERROR')
  })

  it.each(['RENTED', 'SOLD'] as const)(
    'does not publish a %s property and keeps its status (409)',
    async (status) => {
      const property = await prisma.property.create({
        data: {
          tenantId,
          responsibleId: actorId,
          title: `Imóvel ${status}`,
          purpose: 'RENT',
          type: 'APARTMENT',
          price: 2000,
          status,
          address: {
            create: {
              street: 'Rua A',
              number: '1',
              neighborhood: 'Centro',
              city: 'Curitiba',
              state: 'PR',
              zipCode: '80000000',
            },
          },
          media: { create: [{ url: 'https://cdn.ketris.dev/x.jpg', type: 'PHOTO', position: 0 }] },
        },
      })

      const response = await publish(buildRequest('POST', property.id), context(property.id))
      const json = await response.json()

      expect(response.status).toBe(409)
      expect(json.error.code).toBe('PROPERTY_PUBLISH_STATUS_NOT_ALLOWED')
      expect((await prisma.property.findUniqueOrThrow({ where: { id: property.id } })).status).toBe(
        status,
      )
    },
  )

  it('lets management unpublish the property and blocks the responsible broker', async () => {
    const beforeUnpublish = await prisma.property.findUniqueOrThrow({
      where: { id: completePropertyId },
    })
    const denied = await unpublish(
      buildRequest('POST', completePropertyId),
      context(completePropertyId),
    )
    expect(denied.status).toBe(403)
    expect((await denied.json()).error.code).toBe('PROPERTY_PUBLICATION_FORBIDDEN')
    const response = await unpublish(
      buildRequest('POST', completePropertyId, undefined, adminToken),
      context(completePropertyId),
    )
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.property.status).toBe('INACTIVE')
    expect(json.property.publishedAt).toBe(beforeUnpublish.publishedAt?.toISOString())
  })

  it('inactivates the property through DELETE and preserves its data', async () => {
    const response = await DELETE(
      buildRequest('DELETE', incompletePropertyId),
      context(incompletePropertyId),
    )

    expect(response.status).toBe(204)

    const afterDelete = await prisma.property.findUnique({ where: { id: incompletePropertyId } })
    expect(afterDelete?.status).toBe('INACTIVE')
  })

  it('inactivates the property even with a linked proposal', async () => {
    const propertyWithOpportunity = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: actorId,
        title: 'Imóvel com proposta',
        purpose: 'RENT',
        type: 'APARTMENT',
        price: 2500,
        status: 'DRAFT',
      },
    })
    await prisma.opportunity.create({
      data: {
        tenantId,
        propertyId: propertyWithOpportunity.id,
        responsibleId: await propertyResponsibleId(prisma, propertyWithOpportunity.id),
        interestedName: 'Interessado Teste',
        interestedEmail: 'interessado-teste@example.com',
        proposedValue: 2500,
      },
    })

    const response = await DELETE(
      buildRequest('DELETE', propertyWithOpportunity.id),
      context(propertyWithOpportunity.id),
    )
    expect(response.status).toBe(204)

    const stillExists = await prisma.property.findUnique({
      where: { id: propertyWithOpportunity.id },
    })
    expect(stillExists?.status).toBe('INACTIVE')
    expect(
      await prisma.opportunity.count({ where: { propertyId: propertyWithOpportunity.id } }),
    ).toBe(1)
  })
})
