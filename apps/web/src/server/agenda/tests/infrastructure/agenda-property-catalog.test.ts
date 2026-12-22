// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import {
  PrismaAgendaPropertyCatalog,
  agendaEventPropertyWhere,
  agendaPropertyWhere,
} from '../../infrastructure/prisma-agenda-property-catalog'

vi.mock('@server/db/prisma', () => ({
  prisma: { property: { findMany: vi.fn(), count: vi.fn() }, $transaction: vi.fn() },
}))
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(prisma.$transaction).mockImplementation(
    async (callback: unknown) => (callback as (tx: unknown) => unknown)(prisma) as never,
  )
})
it('keeps the responsible user, property owner and active contract filters in all projections', () => {
  const actor = { actorTenantId: 'tenant', actorUserId: 'user' }
  expect(agendaPropertyWhere({ ...actor, actorRole: 'OWNER' })).toEqual({ tenantId: 'tenant' })
  expect(agendaPropertyWhere({ ...actor, actorRole: 'AGENT' })).toEqual({
    tenantId: 'tenant',
    responsibleId: 'user',
  })
  expect(agendaPropertyWhere({ ...actor, actorRole: 'PROPERTY_OWNER' })).toEqual({
    tenantId: 'tenant',
    ownerId: 'user',
  })
  expect(agendaPropertyWhere({ ...actor, actorRole: 'RENTER' })).toEqual({
    contracts: {
      some: { status: 'ACTIVE', parties: { some: { role: 'RENTER', userId: 'user' } } },
    },
  })
})
it('projects only the authorized label and paginates in the database, without loading full records', async () => {
  vi.mocked(prisma.property.findMany).mockResolvedValue([
    { id: 'p1', title: 'Apartamento', address: { neighborhood: 'Centro', city: 'São Paulo' } },
  ] as never)
  vi.mocked(prisma.property.count).mockResolvedValue(26)
  const result = await new PrismaAgendaPropertyCatalog().list({
    actorTenantId: 'tenant',
    actorUserId: 'user',
    actorRole: 'AGENT',
    page: 2,
    pageSize: 25,
    search: 'Centro',
  })
  expect(result).toEqual({
    items: [{ id: 'p1', label: 'Apartamento - Centro, São Paulo' }],
    total: 26,
    page: 2,
    pageSize: 25,
  })
  expect(prisma.property.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        tenantId: 'tenant',
        responsibleId: 'user',
        OR: expect.any(Array),
      }),
      skip: 25,
      take: 25,
      select: { id: true, title: true, address: { select: { neighborhood: true, city: true } } },
    }),
  )
})
it('does not query the database when there is no property to summarize', async () => {
  expect(
    await new PrismaAgendaPropertyCatalog().summaries(
      { actorTenantId: 'tenant', actorUserId: 'user', actorRole: 'OWNER' },
      [],
    ),
  ).toEqual([])
  expect(prisma.property.findMany).not.toHaveBeenCalled()
})
it('resolves the property of the broker events in the whole tenant, without filtering by responsible user', () => {
  const actor = { actorTenantId: 'tenant', actorUserId: 'user' }
  expect(agendaEventPropertyWhere({ ...actor, actorRole: 'AGENT' })).toEqual({ tenantId: 'tenant' })
  expect(agendaEventPropertyWhere({ ...actor, actorRole: 'PROPERTY_OWNER' })).toEqual({
    tenantId: 'tenant',
    ownerId: 'user',
  })
})
it('shows the property label of another broker without access to the property record', async () => {
  vi.mocked(prisma.property.findMany).mockResolvedValue([
    {
      id: 'own',
      title: 'Casa própria',
      address: { neighborhood: 'Centro', city: 'Itajubá' },
      responsibleId: 'user',
    },
    {
      id: 'other',
      title: 'Cobertura',
      address: { neighborhood: 'Sossego', city: 'Piranguinho' },
      responsibleId: 'other-agent',
    },
  ] as never)
  const result = await new PrismaAgendaPropertyCatalog().summaries(
    { actorTenantId: 'tenant', actorUserId: 'user', actorRole: 'AGENT' },
    ['own', 'other'],
  )
  expect(result).toEqual([
    { id: 'own', label: 'Casa própria - Centro, Itajubá', accessible: true },
    { id: 'other', label: 'Cobertura - Sossego, Piranguinho', accessible: false },
  ])
  expect(prisma.property.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { tenantId: 'tenant', id: { in: ['own', 'other'] } } }),
  )
})
it('keeps access to the property record for the agency management', async () => {
  vi.mocked(prisma.property.findMany).mockResolvedValue([
    { id: 'p1', title: 'Cobertura', address: null, responsibleId: 'agent' },
  ] as never)
  expect(
    await new PrismaAgendaPropertyCatalog().summaries(
      { actorTenantId: 'tenant', actorUserId: 'manager', actorRole: 'OWNER' },
      ['p1'],
    ),
  ).toEqual([{ id: 'p1', label: 'Cobertura', accessible: true }])
})
