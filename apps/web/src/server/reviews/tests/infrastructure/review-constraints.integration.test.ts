import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

const database = new pg.Client({ connectionString: process.env.DATABASE_URL })
const slug = 'review-constraints-' + randomUUID()
const tenantIds: string[] = []
const ids = {
  tenant: '',
  otherTenant: '',
  author: '',
  provider: '',
  foreignProvider: '',
  foreignBroker: '',
  ticket: '',
}

async function createTenant(name: string, suffix: string) {
  const tenant = await prisma.tenant.create({ data: { name, slug: `${slug}-${suffix}` } })
  tenantIds.push(tenant.id)
  return tenant
}

async function createAuthor(role: 'OWNER' | 'AGENT' | 'RENTER' = 'OWNER') {
  const author = await prisma.user.create({
    data: {
      tenantId: ids.tenant,
      name: 'Autor ' + role,
      email: `${slug}-${randomUUID()}@example.test`,
      passwordHash: 'x',
      role,
    },
  })
  return author.id
}

function reviewRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'review-' + randomUUID(),
    tenantId: ids.tenant,
    authorUserId: ids.author,
    authorRole: 'OWNER',
    subjectType: 'MAINTENANCE_PROVIDER',
    subjectProviderId: ids.provider,
    sourceType: 'MAINTENANCE_TICKET',
    sourceMaintenanceTicketId: ids.ticket,
    updatedAt: new Date(),
    ...overrides,
  }
}

async function insertReview(row: ReturnType<typeof reviewRow>) {
  const columns = Object.keys(row)
  await database.query(
    `INSERT INTO reviews (${columns.map((column) => `"${column}"`).join(', ')})
     VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})`,
    Object.values(row),
  )
  return row.id
}

describe('review tables at the database boundary', () => {
  beforeAll(async () => {
    await database.connect()
    const tenant = await createTenant('Avaliações', 'a')
    const otherTenant = await createTenant('Outra imobiliária', 'b')
    ids.tenant = tenant.id
    ids.otherTenant = otherTenant.id
    const author = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Gestora',
        email: `${slug}@example.test`,
        passwordHash: 'x',
        role: 'OWNER',
      },
    })
    ids.author = author.id
    const property = await prisma.property.create({
      data: {
        tenantId: tenant.id,
        responsibleId: author.id,
        title: 'Imóvel avaliado',
        purpose: 'RENT',
        type: 'HOUSE',
        price: 1,
      },
    })
    const provider = await prisma.maintenanceProvider.create({
      data: { tenantId: tenant.id, name: 'Hidro Fácil', fingerprint: `${slug}-provider` },
    })
    ids.provider = provider.id
    const foreignProvider = await prisma.maintenanceProvider.create({
      data: { tenantId: otherTenant.id, name: 'De fora', fingerprint: `${slug}-foreign` },
    })
    ids.foreignProvider = foreignProvider.id
    const foreignBroker = await prisma.user.create({
      data: {
        tenantId: otherTenant.id,
        name: 'Corretor de fora',
        email: `${slug}-foreign-broker@example.test`,
        passwordHash: 'x',
        role: 'AGENT',
      },
    })
    ids.foreignBroker = foreignBroker.id
    const ticket = await prisma.maintenanceTicket.create({
      data: {
        tenantId: tenant.id,
        propertyId: property.id,
        providerId: provider.id,
        category: 'OTHER',
        status: 'RESOLVED',
        title: 'Chamado',
        description: 'Descrição',
        openedById: author.id,
        openedByName: author.name,
      },
    })
    ids.ticket = ticket.id
  }, 60_000)

  afterAll(async () => {
    for (const tenantId of tenantIds) await prisma.tenant.delete({ where: { id: tenantId } })
    await database.end()
    await prisma.$disconnect()
  })

  it('grava uma avaliação válida com as notas por critério', async () => {
    const reviewId = await insertReview(
      reviewRow({ authorUserId: await createAuthor('AGENT'), authorRole: 'AGENT' }),
    )
    await database.query(
      `INSERT INTO review_scores ("tenantId", "reviewId", criterion, score, "updatedAt")
       VALUES ($1, $2, 'QUALITY', 1, now()), ($1, $2, 'PRICE', 5, now())`,
      [ids.tenant, reviewId],
    )

    const stored = await prisma.review.findUniqueOrThrow({
      where: { id: reviewId },
      include: { scores: true },
    })
    expect(stored.status).toBe('PUBLISHED')
    expect(stored.scores.map(({ score }) => score).sort()).toEqual([1, 5])
  })

  it('recusa nota fora de 1 a 5', async () => {
    const reviewId = await insertReview(
      reviewRow({ authorUserId: await createAuthor('RENTER'), authorRole: 'RENTER' }),
    )

    for (const score of [0, 6]) {
      await expect(
        database.query(
          `INSERT INTO review_scores ("tenantId", "reviewId", criterion, score, "updatedAt")
           VALUES ($1, $2, 'SERVICE', $3, now())`,
          [ids.tenant, reviewId, score],
        ),
      ).rejects.toMatchObject({ code: '23514', constraint: 'review_scores_score_check' })
    }
  })

  it('exige exatamente um avaliado e uma origem, de acordo com o tipo', async () => {
    const invalidRows = [
      [reviewRow({ subjectProviderId: null }), 'reviews_subject_check'],
      [reviewRow({ subjectType: 'AGENCY' }), 'reviews_subject_check'],
      [reviewRow({ sourceMaintenanceTicketId: null }), 'reviews_source_check'],
      [reviewRow({ sourceType: 'VISIT' }), 'reviews_source_check'],
    ] as const

    for (const [row, constraint] of invalidRows) {
      await expect(insertReview(row)).rejects.toMatchObject({ code: '23514', constraint })
    }
  })

  it('recusa comentário vazio ou com mais de 1000 caracteres', async () => {
    for (const comment of ['', 'a'.repeat(1001)]) {
      await expect(insertReview(reviewRow({ comment }))).rejects.toMatchObject({
        code: '23514',
        constraint: 'reviews_comment_length_check',
      })
    }
  })

  it('aceita uma só avaliação por chamado, autor e tipo de avaliado', async () => {
    const authorUserId = await createAuthor('AGENT')
    await insertReview(reviewRow({ authorUserId, authorRole: 'AGENT' }))

    await expect(
      insertReview(reviewRow({ authorUserId, authorRole: 'AGENT' })),
    ).rejects.toMatchObject({ code: '23505', constraint: 'reviews_one_per_ticket_author_subject' })
  })

  it('recusa prestador de outra imobiliária', async () => {
    await expect(
      insertReview(
        reviewRow({ authorUserId: await createAuthor(), subjectProviderId: ids.foreignProvider }),
      ),
    ).rejects.toMatchObject({
      code: '23503',
      constraint: 'reviews_subjectProviderId_tenantId_fkey',
    })
  })

  it('recusa corretor de outra imobiliária', async () => {
    const row = reviewRow({
      authorUserId: await createAuthor(),
      subjectType: 'BROKER',
      subjectProviderId: null,
      subjectBrokerId: ids.foreignBroker,
    })

    await expect(insertReview(row)).rejects.toMatchObject({
      code: '23503',
      constraint: 'reviews_subjectBrokerId_tenantId_fkey',
    })
  })

  it('recusa nota e histórico gravados com o tenant de outra imobiliária', async () => {
    const reviewId = await insertReview(reviewRow({ authorUserId: await createAuthor() }))

    await expect(
      database.query(
        `INSERT INTO review_scores ("tenantId", "reviewId", criterion, score, "updatedAt")
         VALUES ($1, $2, 'QUALITY', 5, now())`,
        [ids.otherTenant, reviewId],
      ),
    ).rejects.toMatchObject({ code: '23503', constraint: 'review_scores_reviewId_tenantId_fkey' })
    await expect(
      database.query(
        `INSERT INTO review_audit_events (id, "tenantId", "reviewId", action)
         VALUES ($1, $2, $3, 'CREATED')`,
        ['audit-' + randomUUID(), ids.otherTenant, reviewId],
      ),
    ).rejects.toMatchObject({
      code: '23503',
      constraint: 'review_audit_events_reviewId_tenantId_fkey',
    })
  })

  it('não aceita quem removeu sem a data da remoção', async () => {
    const row = reviewRow({ authorUserId: await createAuthor(), deletedById: ids.author })

    await expect(insertReview(row)).rejects.toMatchObject({
      code: '23514',
      constraint: 'reviews_deleted_by_check',
    })
  })

  it('apaga notas e histórico junto com a avaliação', async () => {
    const reviewId = await insertReview(reviewRow({ authorUserId: await createAuthor() }))
    await database.query(
      `INSERT INTO review_scores ("tenantId", "reviewId", criterion, score, "updatedAt")
       VALUES ($1, $2, 'QUALITY', 4, now())`,
      [ids.tenant, reviewId],
    )
    await database.query(
      `INSERT INTO review_audit_events (id, "tenantId", "reviewId", action)
       VALUES ($1, $2, $3, 'CREATED')`,
      ['audit-' + randomUUID(), ids.tenant, reviewId],
    )

    await database.query('DELETE FROM reviews WHERE id = $1', [reviewId])

    expect(await prisma.reviewScore.count({ where: { reviewId } })).toBe(0)
    expect(await prisma.reviewAuditEvent.count({ where: { reviewId } })).toBe(0)
  })

  it('mantém a avaliação anônima quando o autor é apagado', async () => {
    const authorUserId = await createAuthor()
    const reviewId = await insertReview(reviewRow({ authorUserId }))

    await prisma.user.delete({ where: { id: authorUserId } })

    const stored = await prisma.review.findUniqueOrThrow({ where: { id: reviewId } })
    expect(stored.authorUserId).toBeNull()
    expect(stored.authorRole).toBe('OWNER')
  })
})
