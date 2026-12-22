import type { PublicAgencyProfile } from '../../types/public-agency-profile'
import type { PublicBrokerProfile } from '../../types/public-broker-profile'

export function publicAgencyProfileFixture(
  overrides: Partial<PublicAgencyProfile> = {},
): PublicAgencyProfile {
  return {
    id: 'agency-1',
    displayName: 'Morada Prime Imóveis',
    headline: null,
    summary: null,
    legalCreci: 'J-48210',
    headquarters: 'São Paulo, SP',
    address: null,
    phone: null,
    email: null,
    coverage: [],
    segments: [],
    yearsInMarket: null,
    primaryColor: null,
    secondaryColor: null,
    backgroundColor: null,
    logoUrl: null,
    bannerUrl: null,
    status: 'PUBLISHED',
    publishedAt: '2026-12-01T12:00:00.000Z',
    stats: { activeListings: 0, brokersCount: 0, dealsClosed: 0 },
    team: [],
    featuredListings: [],
    ...overrides,
  }
}

export function publicBrokerProfileFixture(
  overrides: Partial<PublicBrokerProfile> = {},
): PublicBrokerProfile {
  return {
    id: 'broker-1',
    agencyName: 'Morada Prime Imóveis',
    displayName: 'Ana Almeida',
    email: 'ana@moradaprime.example.test',
    headline: null,
    summary: null,
    creci: null,
    phone: null,
    region: null,
    availability: null,
    coverage: [],
    segments: [],
    primaryColor: null,
    secondaryColor: null,
    backgroundColor: null,
    avatarUrl: null,
    bannerUrl: null,
    status: 'PUBLISHED',
    publishedAt: '2026-12-01T12:00:00.000Z',
    stats: { activeListings: 0, dealsClosed: 0 },
    recentListings: [],
    ...overrides,
  }
}
