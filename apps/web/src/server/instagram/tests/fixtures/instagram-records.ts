import { randomUUID } from 'node:crypto'
import { prisma } from '@server/db/prisma'

export async function createInstagramUser(tenantId: string, id = `user-${randomUUID()}`) {
  await prisma.user.create({
    data: {
      id,
      tenantId,
      name: 'Instagram test user',
      email: `${id}@example.test`,
      passwordHash: 'test-only',
      role: 'OWNER',
    },
  })
  return id
}

export async function createInstagramProperty(
  tenantId: string,
  responsibleId: string,
  id = `property-${randomUUID()}`,
) {
  await prisma.property.create({
    data: {
      id,
      tenantId,
      responsibleId,
      title: 'Instagram test property',
      type: 'APARTMENT',
      purpose: 'SALE',
      price: 1000,
    },
  })
  return id
}
