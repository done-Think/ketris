import { prisma } from '@server/db/prisma'
import {
  publishedBrokerEligibility,
  publishedPropertyEligibility,
  publishedPropertySql,
} from './public-profile-visibility'

import type { MarketplaceStatsReader } from '../application/ports/marketplace-stats-reader.port'
import type { MarketplaceStats, MarketplaceLocationRow } from '../types/marketplace-stats'

export class PrismaMarketplaceStatsReader implements MarketplaceStatsReader {
  async read(): Promise<MarketplaceStats> {
    const now = new Date()
    const [publishedProperties, publishedBrokers, cities, places] = await Promise.all([
      prisma.property.count({ where: publishedPropertyEligibility(now) }),
      prisma.brokerPublicProfile.count({ where: publishedBrokerEligibility(now) }),
      prisma.propertyAddress.groupBy({
        by: ['city', 'state'],
        where: { property: publishedPropertyEligibility(now) },
      }),
      prisma.$queryRaw<MarketplaceLocationRow[]>`
        SELECT min(btrim(a."city")) AS "location"
        FROM "property_addresses" a
        JOIN "properties" p ON p."id" = a."propertyId" AND p."tenantId" = a."tenantId"
        WHERE ${publishedPropertySql(now)} AND btrim(a."city") <> ''
        GROUP BY lower(btrim(a."city"))
        ORDER BY count(*) DESC, "location" ASC
        LIMIT 20
      `,
    ])

    const locations = places.map(({ location }) => location)
    return { publishedProperties, publishedBrokers, servedCities: cities.length, locations }
  }
}
