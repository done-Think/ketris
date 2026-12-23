import { Prisma } from '@prisma/client'

import { platformToday } from '@server/platform/public/paid-access'

const visibleTenantStatuses = ['TRIAL', 'ACTIVE'] as const

export const publicTenantEligibility = {
  status: { in: [...visibleTenantStatuses] },
} satisfies Prisma.TenantWhereInput

function publicListingTenantEligibility(now: Date) {
  return {
    ...publicTenantEligibility,
    OR: [
      {
        status: 'ACTIVE',
        OR: [{ billingExempt: true }, { accessUntil: { gte: platformToday(now) } }],
      },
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

export const publicBrokerEligibility = {
  active: true,
  role: { in: ['OWNER', 'AGENT'] },
  membershipApprovedAt: { not: null },
  NOT: { teamInvitation: { is: { acceptedAt: null } } },
  tenant: publicTenantEligibility,
} satisfies Prisma.UserWhereInput

export const publishedBrokerEligibility = {
  status: 'PUBLISHED',
  user: publicBrokerEligibility,
} satisfies Prisma.BrokerPublicProfileWhereInput

export const publicTenantSql = Prisma.sql`t.status IN (${Prisma.join(visibleTenantStatuses)})`

export const publishedBrokerSql = Prisma.sql`
  p.status = 'PUBLISHED' AND u.active = true AND u."membershipApprovedAt" IS NOT NULL
  AND u.role IN ('OWNER', 'AGENT')
  AND NOT EXISTS (
    SELECT 1 FROM team_invitations ti WHERE ti."userId" = u.id AND ti."acceptedAt" IS NULL
  )
  AND ${publicTenantSql}
`

export function publishedPropertySql(now: Date) {
  return Prisma.sql`p.status = 'PUBLISHED' AND EXISTS (
    SELECT 1 FROM tenants t WHERE t.id = p."tenantId" AND ${publicTenantSql}
    AND (
      (t.status = 'ACTIVE' AND (t."billingExempt" OR t."accessUntil" >= ${platformToday(now)}::date))
      OR (t.status = 'TRIAL' AND (t."billingExempt" OR t."trialEndsAt" IS NULL OR t."trialEndsAt" > ${now}))
    )
  )`
}

export const publishedAgencySql = Prisma.sql`p.status = 'PUBLISHED' AND ${publicTenantSql}`
