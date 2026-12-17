import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '../prisma'

describe('import records', () => {
  let tenantId: string
  let foreignTenantId: string
  let authorId: string

  beforeAll(async () => {
    tenantId = (
      await prisma.tenant.create({
        data: { name: 'Import fixture', slug: `import-${randomUUID()}` },
      })
    ).id
    foreignTenantId = (
      await prisma.tenant.create({
        data: { name: 'Foreign import fixture', slug: `import-foreign-${randomUUID()}` },
      })
    ).id
    authorId = (
      await prisma.user.create({
        data: {
          tenantId,
          name: 'Import author',
          email: `import-${randomUUID()}@example.test`,
          passwordHash: 'unused',
          role: 'OWNER',
        },
      })
    ).id
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, foreignTenantId] } } })
    await prisma.$disconnect()
  })

  it('keeps one entity per spreadsheet key, kind and tenant', async () => {
    const record = { kind: 'PROPERTY' as const, externalKey: 'IMV-001', createdById: authorId }
    await prisma.importRecord.create({ data: { ...record, tenantId, entityId: 'property-a' } })

    await expect(
      prisma.importRecord.create({ data: { ...record, tenantId, entityId: 'property-b' } }),
    ).rejects.toMatchObject({ code: 'P2002' })
    await expect(
      prisma.importRecord.create({
        data: { ...record, kind: 'CONTRACT', tenantId, entityId: 'contract-a' },
      }),
    ).resolves.toMatchObject({ kind: 'CONTRACT' })
    await expect(
      prisma.importRecord.create({
        data: { ...record, createdById: null, tenantId: foreignTenantId, entityId: 'property-c' },
      }),
    ).resolves.toMatchObject({ tenantId: foreignTenantId })
  })

  it('keeps the record when its author is deleted', async () => {
    const author = await prisma.user.create({
      data: {
        tenantId,
        name: 'Removed author',
        email: `import-removed-${randomUUID()}@example.test`,
        passwordHash: 'unused',
        role: 'OWNER',
      },
    })
    const record = await prisma.importRecord.create({
      data: {
        tenantId,
        kind: 'PROPERTY',
        externalKey: `IMV-${randomUUID()}`,
        entityId: 'property-d',
        createdById: author.id,
      },
    })

    await prisma.user.delete({ where: { id: author.id } })

    await expect(
      prisma.importRecord.findUniqueOrThrow({ where: { id: record.id } }),
    ).resolves.toMatchObject({ createdById: null, entityId: 'property-d' })
  })
})
