import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { GET, POST } from '../route'
import { GET as listOwners } from '../owners/route'
import { GET as getProperty, PATCH } from '../[id]/route'
import { GET as getPublicProperty } from '../../marketplace/properties/[id]/route'
import { setupPropertyListIntegration } from './fixtures/property-list-route'

describe('/api/properties (integration)', () => {
  const integration = setupPropertyListIntegration()
  const { tokenService } = integration
  let tenantId: string
  let otherTenantId: string
  let actorId: string
  let actorToken: string
  let renterToken: string
  let otherAgentToken: string
  let adminToken: string
  let createdPropertyId: string
  let otherTenantPropertyId: string
  let otherAgentPropertyId: string

  beforeAll(() => {
    ;({
      tenantId,
      otherTenantId,
      actorId,
      actorToken,
      renterToken,
      otherAgentToken,
      adminToken,
      otherTenantPropertyId,
      otherAgentPropertyId,
    } = integration.fixture)
  })

  function buildRequest(method: string, body?: unknown, token?: string): NextRequest {
    return new NextRequest('http://localhost/api/properties', {
      method,
      ...(body ? { body: JSON.stringify(body) } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
  }

  it('creates a draft property with address and media', async () => {
    const response = await POST(
      buildRequest(
        'POST',
        {
          title: 'Apartamento Batel',
          description: 'Pronto para morar',
          purpose: 'RENT',
          type: 'APARTMENT',
          listing: {
            amenities: ['FURNISHED'],
            negotiationTerms: 'A combinar',
            publishAfterReview: false,
            allowWhatsappContact: true,
            featured: false,
          },
          bedrooms: 2,
          bathrooms: 1,
          parkingSpots: 1,
          areaSqm: 65,
          price: 3000,
          condoFee: 500,
          propertyTax: 120,
          address: {
            street: 'Rua Buenos Aires',
            number: '123',
            neighborhood: 'Batel',
            city: 'Curitiba',
            state: 'PR',
            zipCode: '80250070',
          },
          media: [{ url: `/api/properties/media/properties/${tenantId}/photo.jpg` }],
        },
        actorToken,
      ),
    )
    const json = await response.json()

    expect(response.status).toBe(201)
    expect(json.property.tenantId).toBe(tenantId)
    expect(json.property.status).toBe('DRAFT')
    expect(json.property.address.city).toBe('Curitiba')
    expect(json.property.address.latitude).toBeNull()
    expect(json.locationPending).toBe(true)
    expect(json.property.media).toHaveLength(1)
    expect(json.property.listing.amenities).toEqual(['FURNISHED'])
    createdPropertyId = json.property.id
  })

  it('persists the listing and allows clearing its options without publishing automatically', async () => {
    const listing = {
      amenities: ['FURNISHED', 'PET_FRIENDLY'],
      negotiationTerms: 'Caução de dois aluguéis',
      publishAfterReview: true,
      allowWhatsappContact: true,
      featured: true,
    }
    const context = { params: Promise.resolve({ id: createdPropertyId }) }
    const update = await PATCH(buildRequest('PATCH', { listing }, actorToken), context)
    expect(update.status).toBe(200)
    const expectedListing = { ...listing, negotiationConditions: [] }
    expect((await update.json()).property.listing).toEqual(expectedListing)

    const read = await getProperty(buildRequest('GET', undefined, actorToken), context)
    const { property } = await read.json()
    expect(property.listing).toEqual(expectedListing)
    expect(property.status).toBe('DRAFT')

    const priceUpdate = await PATCH(buildRequest('PATCH', { price: 3500 }, actorToken), context)
    expect((await priceUpdate.json()).property.listing).toEqual(expectedListing)

    const cleared = {
      ...listing,
      amenities: [],
      negotiationTerms: null,
      publishAfterReview: false,
      allowWhatsappContact: false,
      featured: false,
    }
    const clear = await PATCH(buildRequest('PATCH', { listing: cleared }, actorToken), context)
    expect((await clear.json()).property.listing).toEqual({ ...cleared, negotiationConditions: [] })
  })

  it('lists only the properties of the actor tenant', async () => {
    const response = await GET(buildRequest('GET', undefined, actorToken))
    const json = await response.json()

    const ids = json.properties.map((property: { id: string }) => property.id)
    expect(response.status).toBe(200)
    expect(ids).toContain(createdPropertyId)
    expect(ids).not.toContain(otherTenantPropertyId)
  })

  it('hides the properties of another broker of the same agency from a broker in the list', async () => {
    const response = await GET(buildRequest('GET', undefined, actorToken))
    const json = await response.json()

    const ids = json.properties.map((property: { id: string }) => property.id)
    expect(ids).toContain(createdPropertyId)
    expect(ids).not.toContain(otherAgentPropertyId)
  })

  it('shows the agency admin the properties of every broker of the tenant', async () => {
    const response = await GET(buildRequest('GET', undefined, adminToken))
    const json = await response.json()

    const ids = json.properties.map((property: { id: string }) => property.id)
    expect(ids).toContain(createdPropertyId)
    expect(ids).toContain(otherAgentPropertyId)
  })

  it('shows each broker only their own property in the list', async () => {
    const response = await GET(buildRequest('GET', undefined, otherAgentToken))
    const json = await response.json()

    const ids = json.properties.map((property: { id: string }) => property.id)
    expect(ids).toContain(otherAgentPropertyId)
    expect(ids).not.toContain(createdPropertyId)
  })

  it('returns 401 without an Authorization header', async () => {
    const response = await GET(buildRequest('GET'))

    expect(response.status).toBe(401)
  })

  it('returns 403 when a RENTER tries to create a property', async () => {
    const response = await POST(
      buildRequest(
        'POST',
        {
          title: 'Tentativa de locatário',
          purpose: 'RENT',
          type: 'APARTMENT',
          price: 1000,
        },
        renterToken,
      ),
    )
    const json = await response.json()

    expect(response.status).toBe(403)
    expect(json.error.code).toBe('FORBIDDEN')
  })

  it('allows only active owners of the same tenant and keeps the automatic owner link', async () => {
    const owner = await prisma.user.create({
      data: {
        tenantId,
        name: 'Proprietário ativo',
        email: `owner-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'PROPERTY_OWNER',
      },
    })
    const inactive = await prisma.user.create({
      data: {
        tenantId,
        name: 'Proprietário inativo',
        email: `owner-inactive-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'PROPERTY_OWNER',
        active: false,
      },
    })
    const outsider = await prisma.user.create({
      data: {
        tenantId: otherTenantId,
        name: 'Outro tenant',
        email: `owner-other-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'PROPERTY_OWNER',
      },
    })
    const directory = await (await listOwners(buildRequest('GET', undefined, actorToken))).json()
    expect(directory.owners).toContainEqual({ id: owner.id, name: owner.name })
    expect(directory.owners.map((item: { id: string }) => item.id)).not.toContain(inactive.id)
    expect(directory.owners.map((item: { id: string }) => item.id)).not.toContain(outsider.id)
    const payload = {
      title: 'Imóvel com proprietário',
      type: 'HOUSE',
      purpose: 'RENT',
      price: 2000,
      ownerId: owner.id,
    }
    const created = await POST(buildRequest('POST', payload, actorToken))
    expect(created.status).toBe(201)
    const linkedProperty = (await created.json()).property
    expect(linkedProperty.ownerId).toBe(owner.id)
    for (const id of [inactive.id, outsider.id, actorId]) {
      const denied = await POST(buildRequest('POST', { ...payload, ownerId: id }, actorToken))
      expect(denied.status).toBe(400)
      expect((await denied.json()).error.code).toBe('PROPERTY_OWNER_INVALID')
      const update = await PATCH(buildRequest('PATCH', { ownerId: id }, actorToken), {
        params: Promise.resolve({ id: createdPropertyId }),
      })
      expect(update.status).toBe(400)
    }
    const ownerToken = await tokenService.sign({
      id: owner.id,
      tenantId,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      active: owner.active,
      membershipApprovedAt: owner.membershipApprovedAt,
    })
    const owned = await POST(buildRequest('POST', { ...payload, ownerId: outsider.id }, ownerToken))
    expect(owned.status).toBe(201)
    expect((await owned.json()).property.ownerId).toBe(owner.id)
    expect((await listOwners(buildRequest('GET', undefined, ownerToken))).status).toBe(403)
    expect((await listOwners(buildRequest('GET', undefined, renterToken))).status).toBe(403)
    await prisma.user.update({ where: { id: owner.id }, data: { active: false } })
    const historicalLink = await PATCH(
      buildRequest('PATCH', { title: 'Título atualizado', ownerId: owner.id }, actorToken),
      { params: Promise.resolve({ id: linkedProperty.id }) },
    )
    expect(historicalLink.status).toBe(200)
    expect((await historicalLink.json()).property.ownerId).toBe(owner.id)
    const newLink = await PATCH(buildRequest('PATCH', { ownerId: owner.id }, actorToken), {
      params: Promise.resolve({ id: createdPropertyId }),
    })
    expect(newLink.status).toBe(400)
  })

  it('persists selected conditions, preserves legacy text and exposes only the published property publicly', async () => {
    const listing = {
      amenities: [],
      negotiationTerms: 'Informação anterior',
      negotiationConditions: ['ACCEPTS_FINANCING', 'REQUIRES_DOWN_PAYMENT'],
      publishAfterReview: false,
      allowWhatsappContact: false,
      featured: false,
    }
    const create = await POST(
      new NextRequest('http://localhost/api/properties', {
        method: 'POST',
        headers: { authorization: `Bearer ${actorToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Negotiation conditions',
          purpose: 'BOTH',
          type: 'HOUSE',
          price: 500000,
          rentalPrice: 2000,
          listing,
        }),
      }),
    )
    expect(create.status).toBe(201)
    const { property } = await create.json()
    expect(property.listing.negotiationConditions).toEqual(listing.negotiationConditions)
    const update = await PATCH(
      new NextRequest(`http://localhost/api/properties/${property.id}`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${actorToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          purpose: 'RENT',
          listing: { ...listing, negotiationConditions: ['REQUIRES_DEPOSIT'] },
        }),
      }),
      { params: Promise.resolve({ id: property.id }) },
    )
    expect(update.status).toBe(200)
    const saved = await prisma.property.findUniqueOrThrow({ where: { id: property.id } })
    expect(saved.negotiationConditions).toEqual(['REQUIRES_DEPOSIT'])
    expect(saved.negotiationTerms).toBe(listing.negotiationTerms)
    const readPublic = () =>
      getPublicProperty(
        new NextRequest(`http://localhost/api/marketplace/properties/${property.id}`),
        { params: Promise.resolve({ id: property.id }) },
      )
    expect((await readPublic()).status).toBe(404)
    await prisma.property.update({
      where: { id: property.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    })
    const response = await readPublic()
    expect(response.status).toBe(200)
    const publicBody = await response.json()
    expect(publicBody.property).toMatchObject({
      negotiationConditions: ['REQUIRES_DEPOSIT'],
      negotiationTerms: listing.negotiationTerms,
    })
    expect(publicBody.property).not.toHaveProperty('tenantId')
  })
})
