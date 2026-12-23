import { randomUUID } from 'node:crypto'

import type { Prisma } from '@prisma/client'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { platformToday } from '@server/platform/public/paid-access'

import { PropertyNotFoundError } from '../../domain/errors'
import { PrismaAgencyProfileRepository } from '../../infrastructure/prisma-agency-profile.repository'
import { PrismaBrokerProfileRepository } from '../../infrastructure/prisma-broker-profile.repository'
import { PrismaFavoritePropertyRepository } from '../../infrastructure/prisma-favorite-property.repository'
import { PrismaInquiryRepository } from '../../infrastructure/prisma-inquiry.repository'
import { PrismaMarketplaceStatsReader } from '../../infrastructure/prisma-marketplace-stats.reader'
import { PrismaPublicPropertyRepository } from '../../infrastructure/prisma-public-property.repository'
import { listPublicSitemapRecords } from '../../infrastructure/prisma-sitemap.reader'

const day = 24 * 60 * 60 * 1000

function paidUntilInTwoDays() {
  return new Date(Date.now() + 2 * day)
}

describe('public listing visibility by account billing state', () => {
  const token = randomUUID()
  const tenantId = `0000-listing-tenant-${token}`
  const visitorTenantId = `0000-listing-visitor-tenant-${token}`
  const userId = `0000-listing-user-${token}`
  const visitorId = `0000-listing-visitor-${token}`
  const propertyId = `0000-listing-property-${token}`
  const city = `City ${token}`
  const properties = new PrismaPublicPropertyRepository()
  const agencies = new PrismaAgencyProfileRepository()
  const brokers = new PrismaBrokerProfileRepository()
  const favorites = new PrismaFavoritePropertyRepository()
  const inquiries = new PrismaInquiryRepository()
  const stats = new PrismaMarketplaceStatsReader()

  async function setAccount(data: Prisma.TenantUpdateInput) {
    await prisma.tenant.update({ where: { id: tenantId }, data })
  }

  async function sitemapHasProperty() {
    const records = await listPublicSitemapRecords('properties', 0)
    return records.some(({ id }) => id === propertyId)
  }

  async function readPublicViews() {
    const [search, detail, agency, broker, favorite, home, sitemap] = await Promise.all([
      properties.search({ q: token }, { page: 1, pageSize: 10 }),
      properties.findPublishedById(propertyId),
      agencies.findPublishedById(tenantId),
      brokers.findPublishedById(userId),
      favorites.list({ userId: visitorId, tenantId: visitorTenantId }, 10),
      stats.read(),
      sitemapHasProperty(),
    ])
    return {
      searchTotal: search.totalCount,
      detailFound: detail !== null,
      agencyListings: agency?.stats.activeListings ?? null,
      agencyFeatured: agency?.featuredListings.length ?? null,
      brokerListings: broker?.stats.activeListings ?? null,
      brokerRecent: broker?.recentListings.length ?? null,
      favoriteAvailable: favorite[0]?.available ?? null,
      homeHasCity: home.locations?.includes(city) ?? false,
      sitemap,
    }
  }

  const visible = {
    searchTotal: 1,
    detailFound: true,
    agencyListings: 1,
    agencyFeatured: 1,
    brokerListings: 1,
    brokerRecent: 1,
    favoriteAvailable: true,
    homeHasCity: true,
    sitemap: true,
  }

  beforeAll(async () => {
    await prisma.tenant.createMany({
      data: [
        {
          id: tenantId,
          name: `Agency ${token}`,
          slug: `listing-${token}`,
          status: 'ACTIVE',
          accessUntil: paidUntilInTwoDays(),
        },
        { id: visitorTenantId, name: 'Visitor', slug: `listing-visitor-${token}` },
      ],
    })
    await prisma.user.createMany({
      data: [
        {
          id: userId,
          tenantId,
          name: 'Listing Broker',
          email: `listing-${token}@example.test`,
          passwordHash: 'unused',
          role: 'AGENT',
          membershipApprovedAt: new Date(),
        },
        {
          id: visitorId,
          tenantId: visitorTenantId,
          name: 'Visitor',
          email: `listing-visitor-${token}@example.test`,
          passwordHash: 'unused',
          role: 'RENTER',
        },
      ],
    })
    await prisma.property.create({
      data: {
        id: propertyId,
        tenantId,
        responsibleId: userId,
        title: `Listing ${token}`,
        purpose: 'SALE',
        type: 'APARTMENT',
        price: 100000,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    })
    await prisma.propertyAddress.create({
      data: {
        tenantId,
        propertyId,
        street: 'Rua A',
        number: '1',
        neighborhood: 'Centro',
        city,
        state: 'SP',
        zipCode: '01000-000',
      },
    })
    await prisma.brokerPublicProfile.create({
      data: { userId, displayName: 'Listing Broker', status: 'PUBLISHED' },
    })
    await prisma.agencyPublicProfile.create({
      data: { tenantId, displayName: `Agency ${token}`, status: 'PUBLISHED' },
    })
    await prisma.favoriteProperty.create({
      data: { tenantId: visitorTenantId, userId: visitorId, propertyId },
    })
  })

  afterEach(async () => {
    await setAccount({
      status: 'ACTIVE',
      trialEndsAt: null,
      accessUntil: paidUntilInTwoDays(),
      billingExempt: false,
    })
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, visitorTenantId] } } })
    await prisma.$disconnect()
  })

  it.each([
    { label: 'paid account', data: { status: 'ACTIVE' as const } },
    {
      label: 'paid account on its due day',
      data: {
        status: 'ACTIVE' as const,
        accessUntil: platformToday(new Date()),
      },
    },
    {
      label: 'exempt account without an access date',
      data: { status: 'ACTIVE' as const, accessUntil: null, billingExempt: true },
    },
    {
      label: 'running trial',
      data: { status: 'TRIAL' as const, trialEndsAt: new Date(Date.now() + day) },
    },
    { label: 'trial without an end date', data: { status: 'TRIAL' as const, trialEndsAt: null } },
    {
      label: 'billing-exempt account with an ended trial',
      data: {
        status: 'TRIAL' as const,
        trialEndsAt: new Date(Date.now() - day),
        billingExempt: true,
      },
    },
  ])('shows the published property of a $label on the public site', async ({ data }) => {
    await setAccount(data)

    expect(await readPublicViews()).toEqual(visible)
  })

  it('hides the property of an ended trial everywhere and keeps the profiles online', async () => {
    await setAccount({ status: 'TRIAL', trialEndsAt: new Date(Date.now() - 1000) })

    expect(await readPublicViews()).toEqual({
      searchTotal: 0,
      detailFound: false,
      agencyListings: 0,
      agencyFeatured: 0,
      brokerListings: 0,
      brokerRecent: 0,
      favoriteAvailable: false,
      homeHasCity: false,
      sitemap: false,
    })
    expect((await prisma.property.findUniqueOrThrow({ where: { id: propertyId } })).status).toBe(
      'PUBLISHED',
    )
  })

  it.each(['SUSPENDED', 'BLOCKED', 'CANCELED'] as const)(
    'hides the property and the profiles of a %s account from the public site',
    async (status) => {
      await setAccount({ status })

      const views = await readPublicViews()
      expect(views).toMatchObject({
        searchTotal: 0,
        detailFound: false,
        agencyListings: null,
        brokerListings: null,
        favoriteAvailable: false,
        homeHasCity: false,
        sitemap: false,
      })
    },
  )

  it('hides the properties and the profiles of an active tenant whose access expired', async () => {
    await setAccount({ status: 'ACTIVE', accessUntil: new Date(Date.now() - 2 * day) })

    expect(await readPublicViews()).toMatchObject({
      searchTotal: 0,
      detailFound: false,
      agencyListings: null,
      brokerListings: null,
      favoriteAvailable: false,
      homeHasCity: false,
      sitemap: false,
    })
  })

  it('refuses a site inquiry for the property of an ended trial', async () => {
    await setAccount({ status: 'TRIAL', trialEndsAt: new Date(Date.now() - day) })

    await expect(
      inquiries.create({
        tenantId,
        propertyId,
        leadName: 'Lead',
        leadEmail: `lead-${token}@example.test`,
        leadPhone: null,
        proposedValue: 100000,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(PropertyNotFoundError)
  })

  it('shows the property again as soon as the account is paid', async () => {
    await setAccount({ status: 'TRIAL', trialEndsAt: new Date(Date.now() - day) })
    expect((await readPublicViews()).detailFound).toBe(false)

    await setAccount({ status: 'ACTIVE', accessUntil: paidUntilInTwoDays() })

    expect(await readPublicViews()).toEqual(visible)
  })
})
