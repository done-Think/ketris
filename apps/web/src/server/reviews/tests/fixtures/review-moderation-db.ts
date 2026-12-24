import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { JosePlatformTokenService } from '@server/platform/infrastructure/jose-platform-token.service'

import { reviewsContainer } from '../../container'
import { HmacReviewInvitationTokens } from '../../infrastructure/hmac-review-invitation-tokens'

type TenantRole = 'OWNER' | 'AGENT' | 'RENTER' | 'PROPERTY_OWNER'
type ModeratorRole = 'ADMIN' | 'ADMIN_AGENT' | 'AGENT'

const tenantTokens = new JoseTokenService()
const platformTokens = new JosePlatformTokenService()
const invitationTokens = new HmacReviewInvitationTokens()

export const createdTenantIds: string[] = []
export const createdModeratorIds: string[] = []

export async function seedUser(tenantId: string, role: TenantRole, name: string = role) {
  const row = await prisma.user.create({
    data: {
      tenantId,
      role,
      name,
      email: `moderation-${randomUUID()}@review.test`,
      passwordHash: 'x',
    },
  })
  return { ...row, token: await tenantTokens.sign(row) }
}

export type SeededUser = Awaited<ReturnType<typeof seedUser>>

export async function seedAgency(name: string, { published = true } = {}) {
  const tenant = await prisma.tenant.create({
    data: { name, slug: `review-moderation-${randomUUID()}` },
  })
  createdTenantIds.push(tenant.id)
  const status = published ? 'PUBLISHED' : 'DRAFT'
  const publishedAt = published ? new Date('2026-12-01T10:00:00.000Z') : null
  await prisma.agencyPublicProfile.create({
    data: { tenantId: tenant.id, displayName: name, status, publishedAt },
  })
  const owner = await seedUser(tenant.id, 'OWNER', `Gestora ${name}`)
  const broker = await seedUser(tenant.id, 'AGENT', `Corretor ${name}`)
  const otherBroker = await seedUser(tenant.id, 'AGENT', `Outro corretor ${name}`)
  const renter = await seedUser(tenant.id, 'RENTER')
  const landlord = await seedUser(tenant.id, 'PROPERTY_OWNER')
  await prisma.brokerPublicProfile.create({
    data: { userId: broker.id, displayName: broker.name, status, publishedAt },
  })
  return { tenantId: tenant.id, name, owner, broker, otherBroker, renter, landlord }
}

export type SeededAgency = Awaited<ReturnType<typeof seedAgency>>

function randomPhone(): string {
  const digits = randomUUID().replace(/\D/g, '').padEnd(8, '7').slice(0, 8)
  return `(11) 9${digits}`
}

export async function seedVisitReview(
  agency: SeededAgency,
  { score = 4, comment = null as string | null, email = null as string | null } = {},
) {
  const start = new Date(Date.now() - 2 * 60 * 60_000)
  const visit = await prisma.agendaEvent.create({
    data: {
      tenantId: agency.tenantId,
      responsibleId: agency.broker.id,
      title: 'Visita',
      type: 'VISIT',
      status: 'COMPLETED',
      start,
      end: new Date(start.getTime() + 60 * 60_000),
      participantName: 'Lia Souza',
      participantPhone: randomPhone(),
    },
  })
  const request = {
    tenantId: agency.tenantId,
    visitId: visit.id,
    brokerId: agency.broker.id,
    recipientName: 'Lia Souza',
    email,
    phone: visit.participantPhone ?? randomPhone(),
    propertyLabel: 'Apto 12',
    visitAt: start,
    actorUserId: agency.broker.id,
  }
  const invitation = await reviewsContainer.issueVisitReviewInvitationUseCase.execute(request)
  if (!invitation) throw new Error('The visit review invitation was not issued.')
  const token = invitationTokens.issue(invitation.id).token
  await reviewsContainer.submitInvitationReviewUseCase.execute({
    token,
    broker: [{ criterion: 'SERVICE', score }],
    agency: [{ criterion: 'SERVICE', score }],
    comment,
  })
  const reviews = await prisma.review.findMany({
    where: { tenantId: agency.tenantId, invitationId: invitation.id },
    select: { id: true, subjectType: true },
  })
  const idOf = (subjectType: 'AGENCY' | 'BROKER') =>
    reviews.find((review) => review.subjectType === subjectType)!.id
  return { agencyReviewId: idOf('AGENCY'), brokerReviewId: idOf('BROKER'), token, request }
}

export type SeededVisitReview = Awaited<ReturnType<typeof seedVisitReview>>

export async function seedModerator(role: ModeratorRole, name = `Moderação ${role}`) {
  const admin = await prisma.platformAdmin.create({
    data: {
      name,
      email: `moderator-${randomUUID()}@ketris.dev`,
      passwordHash: 'hash-fake',
      role,
    },
  })
  createdModeratorIds.push(admin.id)
  const token = await platformTokens.sign({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role,
    active: true,
  })
  return { id: admin.id, token }
}

export async function removeModerationSeeds(): Promise<void> {
  if (createdTenantIds.length > 0)
    await prisma.tenant.deleteMany({ where: { id: { in: createdTenantIds } } })
  if (createdModeratorIds.length > 0)
    await prisma.platformAdmin.deleteMany({ where: { id: { in: createdModeratorIds } } })
}

export function apiRequest(
  path: string,
  { method = 'GET', token, body, headers = {} }: ApiRequestOptions = {},
): NextRequest {
  return new NextRequest(`http://localhost/api${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export interface ApiRequestOptions {
  method?: string
  token?: string
  body?: unknown
  headers?: Record<string, string>
}

export function routeParams<Params extends Record<string, string>>(params: Params) {
  return { params: Promise.resolve(params) }
}
