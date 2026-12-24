import { prisma } from '@server/db/prisma'

import type { FavoritePropertyRepository } from '../application/ports/favorite-property-repository.port'
import type {
  FavoritePropertyEntry,
  FavoritePropertyKey,
  FavoritePropertyOwner,
  SavedFavoriteProperty,
} from '../types/favorite-property'
import {
  publicPropertySummarySelect,
  toPublishedPropertySummary,
} from './prisma-public-property.repository'
import { publishedPropertyEligibility } from './public-profile-visibility'

function toSaved(row: { propertyId: string; createdAt: Date }): SavedFavoriteProperty {
  return { propertyId: row.propertyId, savedAt: row.createdAt }
}

export class PrismaFavoritePropertyRepository implements FavoritePropertyRepository {
  async list(owner: FavoritePropertyOwner, limit: number): Promise<FavoritePropertyEntry[]> {
    const rows = await prisma.favoriteProperty.findMany({
      where: owner,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: limit,
      select: {
        propertyId: true,
        createdAt: true,
        property: { select: publicPropertySummarySelect },
      },
    })
    const visible = await prisma.property.findMany({
      where: {
        id: { in: rows.map((row) => row.propertyId) },
        ...publishedPropertyEligibility(new Date()),
      },
      select: { id: true },
    })
    const visibleIds = new Set(visible.map(({ id }) => id))

    return rows.map(({ property, ...row }) =>
      visibleIds.has(row.propertyId)
        ? { ...toSaved(row), available: true, property: toPublishedPropertySummary(property) }
        : {
            ...toSaved(row),
            available: false,
            property: {
              title: property.title,
              city: property.address?.city ?? null,
              neighborhood: property.address?.neighborhood ?? null,
            },
          },
    )
  }

  async find(key: FavoritePropertyKey): Promise<SavedFavoriteProperty | null> {
    const row = await prisma.favoriteProperty.findFirst({
      where: key,
      select: { propertyId: true, createdAt: true },
    })
    return row ? toSaved(row) : null
  }

  saveWithinLimit(key: FavoritePropertyKey, limit: number): Promise<SavedFavoriteProperty | null> {
    const select = { propertyId: true, createdAt: true } as const
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`favorite-properties:${key.userId}`}, 0))`
      const existing = await tx.favoriteProperty.findUnique({
        where: { userId_propertyId: { userId: key.userId, propertyId: key.propertyId } },
        select,
      })
      if (existing) return toSaved(existing)

      const saved = await tx.favoriteProperty.count({
        where: { userId: key.userId, tenantId: key.tenantId },
      })
      if (saved >= limit) return null

      return toSaved(await tx.favoriteProperty.create({ data: key, select }))
    })
  }

  async remove(key: FavoritePropertyKey): Promise<void> {
    await prisma.favoriteProperty.deleteMany({ where: key })
  }
}
