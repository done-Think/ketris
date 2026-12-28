import { prisma } from '@server/db/prisma'

import type { PublicSitemapRecord, SitemapKind } from '../types/sitemap'
import { sitemapPageSize } from '../types/sitemap'
import {
  publishedAgencyEligibility,
  publishedBrokerEligibility,
  publishedPropertyEligibility,
} from './public-profile-visibility'

export async function countPublicSitemapRecords(): Promise<Record<SitemapKind, number>> {
  const now = new Date()
  const [properties, brokers, agencies] = await Promise.all([
    prisma.property.count({ where: publishedPropertyEligibility(now) }),
    prisma.brokerPublicProfile.count({ where: publishedBrokerEligibility(now) }),
    prisma.agencyPublicProfile.count({ where: publishedAgencyEligibility(now) }),
  ])
  return { properties, brokers, agencies }
}

export async function listPublicSitemapRecords(
  kind: SitemapKind,
  page: number,
): Promise<PublicSitemapRecord[]> {
  if (!Number.isSafeInteger(page) || page < 0 || page > Math.floor(2147483647 / sitemapPageSize)) {
    throw new RangeError('Invalid sitemap page.')
  }
  const pagination = { take: sitemapPageSize, skip: page * sitemapPageSize }
  const now = new Date()
  if (kind === 'properties') {
    return prisma.property.findMany({
      where: publishedPropertyEligibility(now),
      ...pagination,
      orderBy: { id: 'asc' },
      select: { id: true, updatedAt: true },
    })
  }
  if (kind === 'brokers') {
    const profiles = await prisma.brokerPublicProfile.findMany({
      where: publishedBrokerEligibility(now),
      ...pagination,
      orderBy: { id: 'asc' },
      select: {
        userId: true,
        updatedAt: true,
        user: { select: { publicAddress: { select: { handle: true, updatedAt: true } } } },
      },
    })
    return profiles.map(({ userId, updatedAt, user }) => ({
      id: userId,
      handle: user.publicAddress?.handle ?? null,
      updatedAt:
        user.publicAddress && user.publicAddress.updatedAt > updatedAt
          ? user.publicAddress.updatedAt
          : updatedAt,
    }))
  }
  const profiles = await prisma.agencyPublicProfile.findMany({
    where: publishedAgencyEligibility(now),
    ...pagination,
    orderBy: { id: 'asc' },
    select: {
      tenantId: true,
      displayName: true,
      legalCreci: true,
      updatedAt: true,
      tenant: { select: { publicAddress: { select: { handle: true, updatedAt: true } } } },
    },
  })
  return profiles.map(({ tenantId, tenant, updatedAt, ...profile }) => ({
    id: tenantId,
    ...profile,
    handle: tenant.publicAddress?.handle ?? null,
    updatedAt:
      tenant.publicAddress && tenant.publicAddress.updatedAt > updatedAt
        ? tenant.publicAddress.updatedAt
        : updatedAt,
  }))
}
