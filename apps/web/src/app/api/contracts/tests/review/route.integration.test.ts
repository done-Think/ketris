import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { PrismaContractReviewRepository } from '@server/contracts/infrastructure/prisma-contract-review.repository'
import { prisma } from '@server/db/prisma'
import { notificationEvents } from '@server/notifications/container'
import {
  landlordRequest,
  removeLandlordTenants,
  routeContext,
} from '@server/shared/tests/fixtures/landlord-contract'

import { GET, PATCH, POST } from '../../[id]/review/route'
import { GET as listPrompts } from '../../review-prompts/route'

const tokens = new JoseTokenService()
const tenantIds: string[] = []
const day = 24 * 60 * 60 * 1000
const overall = (score: number) => ({ scores: [{ criterion: 'OVERALL', score }] })

async function tenant(name: string, accountType: 'AGENCY' | 'INDIVIDUAL' = 'AGENCY') {
  const row = await prisma.tenant.create({ data: { name, slug: randomUUID(), accountType } })
  tenantIds.push(row.id)
  return row
}

async function user(tenantId: string, role: 'OWNER' | 'AGENT' | 'RENTER' | 'PROPERTY_OWNER') {
  const row = await prisma.user.create({
    data: { tenantId, role, name: role, email: `${randomUUID()}@review.test`, passwordHash: 'x' },
  })
  return { ...row, token: await tokens.sign(row) }
}

function sixMonthsAndTwoDaysAgo(): Date {
  const now = new Date()
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, now.getUTCDate() - 2))
  return date
}

describe('/api/contracts/{id}/review (database integration)', () => {
  let s: {
    agencyId: string
    admin: Awaited<ReturnType<typeof user>>
    agent: Awaited<ReturnType<typeof user>>
    owner: Awaited<ReturnType<typeof user>>
    landlord: Awaited<ReturnType<typeof user>>
    renter: Awaited<ReturnType<typeof user>>
    secondRenter: Awaited<ReturnType<typeof user>>
    outsider: Awaited<ReturnType<typeof user>>
    otherAdmin: Awaited<ReturnType<typeof user>>
    active: string
    closed: string
  }

  async function contract(
    agencyId: string,
    responsibleId: string,
    ownerId: string | null,
    status: 'ACTIVE' | 'CLOSED',
    parties: { role: 'RENTER' | 'LANDLORD'; userId: string }[],
  ) {
    const property = await prisma.property.create({
      data: {
        tenantId: agencyId,
        responsibleId,
        ownerId,
        title: `Imóvel ${randomUUID().slice(0, 6)}`,
        purpose: 'RENT',
        type: 'APARTMENT',
        price: 3000,
        status: 'RENTED',
      },
    })
    const opportunity = await prisma.opportunity.create({
      data: {
        tenantId: agencyId,
        propertyId: property.id,
        responsibleId,
        interestedName: 'Inquilino',
        interestedEmail: `${randomUUID()}@review.test`,
        proposedValue: 3000,
        status: 'ACCEPTED',
      },
    })
    const row = await prisma.contract.create({
      data: {
        tenantId: agencyId,
        propertyId: property.id,
        sourceOpportunityId: opportunity.id,
        code: randomUUID(),
        amount: 3000,
        dueDay: 10,
        startDate: sixMonthsAndTwoDaysAgo(),
        endDate: new Date(Date.now() + 200 * day),
        adjustmentIndex: 'IPCA',
        guaranteeType: 'DEPOSIT',
        status,
        ...(status === 'CLOSED' ? { closedAt: new Date(Date.now() - day) } : {}),
      },
    })
    await prisma.contractParty.createMany({
      data: parties.map((party, index) => ({
        tenantId: agencyId,
        contractId: row.id,
        role: party.role,
        userId: party.userId,
        name: party.role,
        cpf: String(index).padStart(11, '0'),
        email: `${randomUUID()}@review.test`,
      })),
    })
    return row.id
  }

  beforeAll(async () => {
    const agency = await tenant('Imobiliária Avaliada')
    const renterHome = await tenant('Inquilinos')
    const other = await tenant('Outra Imobiliária')
    const admin = await user(agency.id, 'OWNER')
    const agent = await user(agency.id, 'AGENT')
    const owner = await user(agency.id, 'PROPERTY_OWNER')
    const renter = await user(renterHome.id, 'RENTER')
    const secondRenter = await user(renterHome.id, 'RENTER')
    const outsider = await user(renterHome.id, 'RENTER')
    const otherAdmin = await user(other.id, 'OWNER')
    const landlord = await user((await tenant('Locador', 'INDIVIDUAL')).id, 'OWNER')
    const active = await contract(agency.id, agent.id, owner.id, 'ACTIVE', [
      { role: 'RENTER', userId: renter.id },
      { role: 'RENTER', userId: secondRenter.id },
      { role: 'LANDLORD', userId: landlord.id },
      { role: 'LANDLORD', userId: admin.id },
    ])
    const closed = await contract(agency.id, agent.id, null, 'CLOSED', [
      { role: 'RENTER', userId: renter.id },
    ])
    s = {
      agencyId: agency.id,
      admin,
      agent,
      owner,
      landlord,
      renter,
      secondRenter,
      outsider,
      otherAdmin,
      active,
      closed,
    }
  }, 60_000)

  afterAll(async () => {
    await removeLandlordTenants(tenantIds)
    await prisma.$disconnect()
  })

  const read = (id: string, token: string) =>
    GET(landlordRequest(`contracts/${id}/review`, token), routeContext(id))
  const rate = (id: string, token: string, body: unknown) =>
    POST(landlordRequest(`contracts/${id}/review`, token, body), routeContext(id))
  const edit = (id: string, token: string, body: unknown) =>
    PATCH(landlordRequest(`contracts/${id}/review`, token, body, 'PATCH'), routeContext(id))
  const prompts = async (token: string) =>
    (await (await listPrompts(landlordRequest('contracts/review-prompts', token))).json()).prompts
  const code = async (response: Response) => (await response.json()).error.code as string

  it('the renter rates the agency in the open semester, once, and edits it', async () => {
    const before = await read(s.active, s.renter.token)
    expect(before.status).toBe(200)
    expect(await before.json()).toMatchObject({
      criteria: ['OVERALL'],
      optionalCriteria: ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'],
      canReview: true,
      period: { key: 'S1', moment: 'PERIODIC' },
      reviewerType: 'RENTER',
      review: null,
    })
    expect(await prompts(s.renter.token)).toEqual(
      expect.arrayContaining([expect.objectContaining({ contractId: s.active, period: 'S1' })]),
    )

    const [first, second] = await Promise.all([
      rate(s.active, s.renter.token, {
        scores: [
          { criterion: 'BILLING_CLARITY', score: 3 },
          { criterion: 'OVERALL', score: 4 },
        ],
        comment: ' Bom atendimento ',
      }),
      rate(s.active, s.renter.token, overall(5)),
    ])
    const statuses = [first.status, second.status].sort()
    expect(statuses).toEqual([201, 409])

    const stored = await prisma.review.findMany({
      where: { sourceContractId: s.active, authorUserId: s.renter.id },
      include: { scores: true },
    })
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({
      tenantId: s.agencyId,
      subjectType: 'AGENCY',
      reviewerType: 'RENTER',
      contractPeriod: 'S1',
    })

    const edited = await edit(s.active, s.renter.token, {
      scores: [
        { criterion: 'OVERALL', score: 2 },
        { criterion: 'SERVICE', score: 5 },
      ],
      comment: null,
    })
    expect(edited.status).toBe(200)
    expect((await edited.json()).review).toMatchObject({
      canEdit: true,
      score: 2,
      scores: [
        { criterion: 'OVERALL', score: 2 },
        { criterion: 'SERVICE', score: 5 },
      ],
      comment: null,
    })
    expect(await prompts(s.renter.token)).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ contractId: s.active })]),
    )
  })

  it('each renter and each landlord rate on their own (one per person and period)', async () => {
    expect((await rate(s.active, s.secondRenter.token, overall(4))).status).toBe(201)
    expect(await prompts(s.owner.token)).toEqual([
      expect.objectContaining({ contractId: s.active, period: 'S1' }),
    ])
    expect(await prompts(s.landlord.token)).toEqual([
      expect.objectContaining({ contractId: s.active, period: 'S1' }),
    ])
    expect((await rate(s.active, s.owner.token, overall(3))).status).toBe(201)
    expect((await rate(s.active, s.landlord.token, overall(5))).status).toBe(201)
    const landlords = await prisma.review.findMany({
      where: { sourceContractId: s.active, authorUserId: { in: [s.owner.id, s.landlord.id] } },
    })
    expect(
      landlords.map(({ reviewerType, contractPeriod }) => [reviewerType, contractPeriod]),
    ).toEqual([
      ['LANDLORD', 'S1'],
      ['LANDLORD', 'S1'],
    ])
  })

  it('the closed contract opens the final review', async () => {
    expect(await (await read(s.closed, s.renter.token)).json()).toMatchObject({
      canReview: true,
      period: { key: 'END', moment: 'CLOSING' },
    })
    const withoutOverall = await rate(s.closed, s.renter.token, {
      scores: [{ criterion: 'SERVICE', score: 5 }],
    })
    expect(withoutOverall.status).toBe(400)
    expect(await code(withoutOverall)).toBe('REVIEW_CRITERIA_MISMATCH')
    expect((await rate(s.closed, s.renter.token, overall(5))).status).toBe(201)
  })

  it('a comment with personal data waits for the moderation and a decided review is locked', async () => {
    const renter = await user(s.renter.tenantId, 'RENTER')
    const id = await contract(s.agencyId, s.agent.id, null, 'ACTIVE', [
      { role: 'RENTER', userId: renter.id },
    ])
    const noticesBefore = await prisma.userNotification.count({
      where: { userId: s.admin.id, kind: 'REVIEW_RECEIVED' },
    })

    const created = await rate(id, renter.token, {
      ...overall(4),
      comment: 'Me liga no 11 98888-7777',
    })

    expect(created.status).toBe(201)
    expect((await created.json()).review).toMatchObject({
      moderationStatus: 'PENDING',
      commentPublic: true,
    })
    const stored = await prisma.review.findFirstOrThrow({
      where: { sourceContractId: id, authorUserId: renter.id },
    })
    expect(stored).toMatchObject({ commentVisibility: 'PUBLIC', contentFlags: ['PHONE'] })
    expect(
      await prisma.userNotification.count({
        where: { userId: s.admin.id, kind: 'REVIEW_RECEIVED' },
      }),
    ).toBe(noticesBefore)

    await prisma.review.update({
      where: { id: stored.id },
      data: { moderationStatus: 'REMOVED', moderatedAt: new Date() },
    })
    const locked = await edit(id, renter.token, { ...overall(5), comment: 'Outro texto' })
    expect(locked.status).toBe(409)
    expect(await code(locked)).toBe('REVIEW_LOCKED_BY_MODERATION')
    expect((await (await read(id, renter.token)).json()).review).toMatchObject({ canEdit: false })
  })

  it('an open dispute locks the edit until the moderation decides it', async () => {
    const renter = await user(s.renter.tenantId, 'RENTER')
    const id = await contract(s.agencyId, s.agent.id, null, 'ACTIVE', [
      { role: 'RENTER', userId: renter.id },
    ])
    expect(
      (await rate(id, renter.token, { ...overall(2), comment: 'Demora no repasse.' })).status,
    ).toBe(201)
    const stored = await prisma.review.findFirstOrThrow({
      where: { sourceContractId: id, authorUserId: renter.id },
    })
    expect((await (await read(id, renter.token)).json()).review).toMatchObject({ canEdit: true })
    const dispute = await prisma.reviewDispute.create({
      data: {
        tenantId: s.agencyId,
        reviewId: stored.id,
        requestedById: s.admin.id,
        reason: 'FAKE',
        details: 'O repasse sempre saiu no prazo combinado.',
      },
    })

    const locked = await edit(id, renter.token, { ...overall(5), comment: 'Outro texto' })

    expect(locked.status).toBe(409)
    expect(await code(locked)).toBe('REVIEW_LOCKED_BY_MODERATION')
    expect((await (await read(id, renter.token)).json()).review).toMatchObject({ canEdit: false })
    expect((await prisma.review.findUniqueOrThrow({ where: { id: stored.id } })).comment).toBe(
      'Demora no repasse.',
    )

    await prisma.reviewDispute.update({
      where: { id: dispute.id },
      data: { outcome: 'REJECTED', decidedAt: new Date() },
    })
    expect((await edit(id, renter.token, { ...overall(3), comment: null })).status).toBe(200)
  })

  it('the agency staff linked as a party cannot rate their own agency', async () => {
    expect(await (await read(s.active, s.admin.token)).json()).toMatchObject({
      canReview: false,
      criteria: [],
    })
    const response = await rate(s.active, s.admin.token, overall(5))
    expect(response.status).toBe(403)
    expect(await code(response)).toBe('REVIEW_NOT_ELIGIBLE')
    expect(await prompts(s.admin.token)).toEqual([])
    expect((await rate(s.active, s.agent.token, overall(5))).status).toBe(403)
  })

  it('answers the same 404 to people outside the contract and to another agency', async () => {
    for (const token of [s.outsider.token, s.otherAdmin.token]) {
      for (const response of [
        await read(s.active, token),
        await rate(s.active, token, overall(5)),
        await edit(s.active, token, overall(5)),
      ]) {
        expect(response.status).toBe(404)
        expect(await code(response)).toBe('CONTRACT_NOT_FOUND')
      }
    }
    expect((await read('missing-contract', s.renter.token)).status).toBe(404)
  })

  it('the daily notice is recorded once per person and period', async () => {
    const repository = new PrismaContractReviewRepository()
    const candidates = await repository.listNoticeCandidates(new Date(Date.now() - 31 * day))
    const active = candidates.find(({ contractId }) => contractId === s.active)
    expect(active?.reviewers.map(({ userId }) => userId).sort()).toEqual(
      [s.renter.id, s.secondRenter.id, s.landlord.id, s.admin.id, s.owner.id].sort(),
    )
    const notice = {
      tenantId: s.agencyId,
      contractId: s.active,
      userId: s.renter.id,
      userTenantId: s.renter.tenantId,
      period: 'S1',
      moment: 'PERIODIC' as const,
    }
    const claims = await Promise.all([
      repository.claimNotice(notice),
      repository.claimNotice(notice),
    ])
    expect(claims.sort()).toEqual([false, true])
  })

  it('the bell notice reaches a renter whose account lives in another tenant', async () => {
    await notificationEvents.contractReviewOpen({
      contractId: s.active,
      userId: s.renter.id,
      userTenantId: s.renter.tenantId,
      moment: 'PERIODIC',
    })

    const rows = await prisma.userNotification.findMany({
      where: { userId: s.renter.id, kind: 'CONTRACT_REVIEW_OPEN' },
      select: { tenantId: true },
    })
    expect(rows).toEqual([{ tenantId: s.renter.tenantId }])
  })
})
