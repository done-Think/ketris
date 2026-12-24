import { Prisma } from '@prisma/client'

import { platformToday } from '@server/platform/public/paid-access'

const memberTenantStatuses = ['TRIAL', 'ACTIVE'] as const

function paidActiveTenant(now: Date) {
  return {
    status: 'ACTIVE',
    OR: [{ billingExempt: true }, { accessUntil: { gte: platformToday(now) } }],
  } satisfies Prisma.TenantWhereInput
}

export function publicTenantEligibility(now: Date) {
  return {
    OR: [paidActiveTenant(now), { status: 'TRIAL' }],
  } satisfies Prisma.TenantWhereInput
}

function publicListingTenantEligibility(now: Date) {
  return {
    OR: [
      paidActiveTenant(now),
      {
        status: 'TRIAL',
        OR: [{ billingExempt: true }, { trialEndsAt: null }, { trialEndsAt: { gt: now } }],
      },
    ],
  } satisfies Prisma.TenantWhereInput
}

export function publishedPropertyEligibility(now: Date) {
  return {
    status: 'PUBLISHED',
    tenant: publicListingTenantEligibility(now),
  } satisfies Prisma.PropertyWhereInput
}

const brokerMemberEligibility = {
  active: true,
  role: { in: ['OWNER', 'AGENT'] },
  membershipApprovedAt: { not: null },
  NOT: { teamInvitation: { is: { acceptedAt: null } } },
} satisfies Prisma.UserWhereInput

export const teamMemberEligibility = {
  ...brokerMemberEligibility,
  tenant: { status: { in: [...memberTenantStatuses] } },
} satisfies Prisma.UserWhereInput

export function publicBrokerEligibility(now: Date) {
  return {
    ...brokerMemberEligibility,
    tenant: publicTenantEligibility(now),
  } satisfies Prisma.UserWhereInput
}

export function publishedBrokerEligibility(now: Date) {
  return {
    status: 'PUBLISHED',
    user: publicBrokerEligibility(now),
  } satisfies Prisma.BrokerPublicProfileWhereInput
}

export function publishedAgencyEligibility(now: Date) {
  return {
    status: 'PUBLISHED',
    tenant: publicTenantEligibility(now),
  } satisfies Prisma.AgencyPublicProfileWhereInput
}

function paidActiveTenantSql(now: Date) {
  return Prisma.sql`(t.status = 'ACTIVE' AND (t."billingExempt" OR t."accessUntil" >= ${platformToday(now)}::date))`
}

export function publicTenantSql(now: Date) {
  return Prisma.sql`(${paidActiveTenantSql(now)} OR t.status = 'TRIAL')`
}

export function publishedBrokerSql(now: Date) {
  return Prisma.sql`
  p.status = 'PUBLISHED' AND u.active = true AND u."membershipApprovedAt" IS NOT NULL
  AND u.role IN ('OWNER', 'AGENT')
  AND NOT EXISTS (
    SELECT 1 FROM team_invitations ti WHERE ti."userId" = u.id AND ti."acceptedAt" IS NULL
  )
  AND ${publicTenantSql(now)}
`
}

export function publishedPropertySql(now: Date) {
  return Prisma.sql`p.status = 'PUBLISHED' AND EXISTS (
    SELECT 1 FROM tenants t WHERE t.id = p."tenantId"
    AND (
      ${paidActiveTenantSql(now)}
      OR (t.status = 'TRIAL' AND (t."billingExempt" OR t."trialEndsAt" IS NULL OR t."trialEndsAt" > ${now}))
    )
  )`
}

export function publishedAgencySql(now: Date) {
  return Prisma.sql`p.status = 'PUBLISHED' AND ${publicTenantSql(now)}`
}
