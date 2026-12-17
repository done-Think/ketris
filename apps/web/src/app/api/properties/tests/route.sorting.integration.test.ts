import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { GET } from '../route'
import { setupPropertyListIntegration } from './fixtures/property-list-route'

describe('/api/properties (integration)', () => {
  const integration = setupPropertyListIntegration()
  let tenantId: string
  let otherTenantId: string
  let actorId: string
  let actorToken: string
  let adminToken: string
  let otherTenantPropertyId: string
  let otherAgentPropertyId: string

  beforeAll(() => {
    ;({
      tenantId,
      otherTenantId,
      actorId,
      actorToken,
      adminToken,
      otherTenantPropertyId,
      otherAgentPropertyId,
    } = integration.fixture)
  })

  it('paginates the results and keeps the counts within the authorized scope', async () => {
    await prisma.property.createMany({
      data: Array.from({ length: 12 }, (_, index) => ({
        tenantId,
        responsibleId: actorId,
        title: `Page test ${index}`,
        purpose: 'RENT' as const,
        type: 'HOUSE' as const,
        price: 2000,
        status: index % 2 === 0 ? ('DRAFT' as const) : ('PUBLISHED' as const),
      })),
    })
    const requestPage = (page: number) =>
      GET(
        new NextRequest(
          `http://localhost/api/properties?search=Page%20test&page=${page}&pageSize=5`,
          { headers: { authorization: `Bearer ${actorToken}` } },
        ),
      )
    const first = await (await requestPage(1)).json()
    const second = await (await requestPage(2)).json()
    const last = await (await requestPage(3)).json()
    expect(first.pagination).toEqual({ page: 1, pageSize: 5, total: 12, totalPages: 3 })
    expect(first.properties).toHaveLength(5)
    expect(second.properties).toHaveLength(5)
    expect(last.properties).toHaveLength(2)
    const ids = [...first.properties, ...second.properties, ...last.properties].map(
      (item: { id: string }) => item.id,
    )
    expect(new Set(ids).size).toBe(12)
    expect(ids).not.toContain(otherTenantPropertyId)
    expect(ids).not.toContain(otherAgentPropertyId)
    expect(first.counts.DRAFT).toBeGreaterThanOrEqual(6)
    expect(first.counts.PUBLISHED).toBe(6)
    const filtered = await (
      await GET(
        new NextRequest(
          'http://localhost/api/properties?search=Page%20test&status=PUBLISHED&pageSize=5',
          { headers: { authorization: `Bearer ${actorToken}` } },
        ),
      )
    ).json()
    expect(filtered.pagination.total).toBe(6)
    expect(filtered.counts).toEqual(first.counts)
  })

  it.each(['page=0', 'pageSize=101'])('rejects invalid pagination: %s', async (query) => {
    const response = await GET(
      new NextRequest(`http://localhost/api/properties?${query}`, {
        headers: { authorization: `Bearer ${actorToken}` },
      }),
    )
    expect(response.status).toBe(400)
  })

  it('sorts sale and rent values over the whole result, before pagination', async () => {
    const variants = [
      { purpose: 'RENT' as const, price: 1000, rentalPrice: null },
      { purpose: 'SALE' as const, price: 300000, rentalPrice: null },
      { purpose: 'BOTH' as const, price: 500000, rentalPrice: 1500 },
      { purpose: 'RENT' as const, price: 2000, rentalPrice: null },
      { purpose: 'SALE' as const, price: 250000, rentalPrice: null },
    ]
    const ids: string[] = []
    for (const [index, values] of variants.entries()) {
      ids.push(
        (
          await prisma.property.create({
            data: {
              ...values,
              tenantId,
              responsibleId: actorId,
              type: 'HOUSE',
              title: `Price sort ${index}`,
            },
          })
        ).id,
      )
    }
    const sorted = async (sortBy: string, page: number, pageSize: number) =>
      (
        await GET(
          new NextRequest(
            `http://localhost/api/properties?search=Price%20sort&sortBy=${sortBy}&sortOrder=asc&page=${page}&pageSize=${pageSize}`,
            { headers: { authorization: `Bearer ${actorToken}` } },
          ),
        )
      ).json()
    const rent = await sorted('rentalValue', 1, 2)
    expect(rent.pagination.total).toBe(5)
    expect(rent.properties.map((item: { id: string }) => item.id)).toEqual([ids[0], ids[2]])
    const second = await sorted('rentalValue', 2, 2)
    expect(second.properties[0].id).toBe(ids[3])
    const sale = await sorted('saleValue', 1, 5)
    expect(sale.properties.slice(0, 3).map((item: { id: string }) => item.id)).toEqual([
      ids[4],
      ids[1],
      ids[2],
    ])
    const byTitle = await sorted('title', 1, 2)
    expect(byTitle.properties.map((item: { id: string }) => item.id)).toEqual([ids[0], ids[1]])
  })
  it.each([
    [
      'pt-BR',
      ['APARTMENT', 'HOUSE', 'PENTHOUSE', 'COMMERCIAL', 'LOFT', 'OTHER', 'STUDIO'],
      ['RENTED', 'PUBLISHED', 'DRAFT', 'INACTIVE', 'SOLD'],
    ],
    [
      'en-US',
      ['APARTMENT', 'COMMERCIAL', 'HOUSE', 'LOFT', 'OTHER', 'PENTHOUSE', 'STUDIO'],
      ['PUBLISHED', 'INACTIVE', 'RENTED', 'SOLD', 'DRAFT'],
    ],
    [
      'es-ES',
      ['APARTMENT', 'PENTHOUSE', 'HOUSE', 'COMMERCIAL', 'LOFT', 'OTHER', 'STUDIO'],
      ['RENTED', 'PUBLISHED', 'DRAFT', 'INACTIVE', 'SOLD'],
    ],
  ] as const)(
    'sorts labels in %s before paginating and keeps tenant isolation',
    async (locale, typeOrder, statusOrder) => {
      const prefix = `Labels-${locale}-${randomUUID()}`
      const types = [
        'STUDIO',
        'HOUSE',
        'PENTHOUSE',
        'OTHER',
        'APARTMENT',
        'COMMERCIAL',
        'LOFT',
      ] as const
      const ids = new Map<string, string>()
      for (const type of types) {
        const row = await prisma.property.create({
          data: {
            tenantId,
            responsibleId: actorId,
            title: `${prefix}-types`,
            purpose: 'RENT',
            type,
            price: 1000,
          },
        })
        ids.set(type, row.id)
      }
      const foreign = await prisma.property.findUniqueOrThrow({
        where: { id: otherTenantPropertyId },
        select: { responsibleId: true },
      })
      await prisma.property.create({
        data: {
          tenantId: otherTenantId,
          responsibleId: foreign.responsibleId,
          title: `${prefix}-types`,
          purpose: 'RENT',
          type: 'APARTMENT',
          price: 1000,
        },
      })
      const read = async (
        part: string,
        sortBy: string,
        page: number,
        size: number,
        direction = 'asc',
        status?: string,
      ) => {
        const response = await GET(
          new NextRequest(
            `http://localhost/api/properties?search=${prefix}-${part}&locale=${locale}&sortBy=${sortBy}&sortOrder=${direction}&page=${page}&pageSize=${size}${status ? `&status=${status}` : ''}`,
            { headers: { authorization: `Bearer ${adminToken}` } },
          ),
        )
        expect(response.status).toBe(200)
        return response.json()
      }
      const all = await read('types', 'type', 1, 25)
      expect(all.pagination.total).toBe(7)
      expect(all.properties.map((property: { id: string }) => property.id)).toEqual(
        typeOrder.map((type) => ids.get(type)),
      )
      const second = await read('types', 'type', 2, 2)
      expect(second.properties.map((property: { id: string }) => property.id)).toEqual(
        typeOrder.slice(2, 4).map((type) => ids.get(type)),
      )
      const descending = await read('types', 'type', 2, 2, 'desc')
      expect(descending.properties.map((property: { id: string }) => property.id)).toEqual(
        [...typeOrder]
          .reverse()
          .slice(2, 4)
          .map((type) => ids.get(type)),
      )
      const statuses = ['SOLD', 'DRAFT', 'RENTED', 'INACTIVE', 'PUBLISHED'] as const
      const statusIds = new Map<string, string>()
      for (const status of statuses) {
        const row = await prisma.property.create({
          data: {
            tenantId,
            responsibleId: actorId,
            title: `${prefix}-statuses`,
            purpose: 'RENT',
            type: 'HOUSE',
            price: 1000,
            status,
          },
        })
        statusIds.set(status, row.id)
      }
      const statusAll = await read('statuses', 'status', 1, 25)
      expect(statusAll.properties.map((property: { status: string }) => property.status)).toEqual(
        statusOrder,
      )
      const filteredPrice = await read('statuses', 'rentalValue', 1, 25, 'asc', 'DRAFT')
      expect(filteredPrice.pagination.total).toBe(1)
      expect(filteredPrice.properties.map((property: { id: string }) => property.id)).toEqual([
        statusIds.get('DRAFT'),
      ])
      const statusPage = await read('statuses', 'status', 2, 2)
      expect(statusPage.pagination.total).toBe(5)
      expect(statusPage.properties.map((property: { id: string }) => property.id)).toEqual(
        statusOrder.slice(2, 4).map((status) => statusIds.get(status)),
      )
    },
  )

  it('rejects an unknown locale in sorting', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/properties?locale=invalid&sortBy=type', {
        headers: { authorization: `Bearer ${actorToken}` },
      }),
    )
    expect(response.status).toBe(400)
  })
})
