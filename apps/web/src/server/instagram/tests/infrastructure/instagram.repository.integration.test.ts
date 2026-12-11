import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { connection, publication } from '../fixtures/instagram'

const repository = new PrismaInstagramRepository()
const tenantA = `instagram-test-${randomUUID()}`
const tenantB = `instagram-test-${randomUUID()}`
const accountId = `instagram-account-${randomUUID()}`
beforeAll(async () => {
  await prisma.tenant.createMany({
    data: [
      { id: tenantA, name: 'Instagram test A', slug: tenantA },
      { id: tenantB, name: 'Instagram test B', slug: tenantB },
    ],
  })
})
afterAll(async () => {
  await prisma.instagramOAuthState.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } })
  await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } })
})

describe('Instagram persistence and concurrency', () => {
  it('keeps connections, states and queued jobs independent for users of the same tenant', async () => {
    const firstUser = `user-${randomUUID()}`
    const secondUser = `user-${randomUUID()}`
    const firstAccount = randomUUID()
    const secondAccount = randomUUID()
    for (const [connectedBy, accountId] of [
      [firstUser, firstAccount],
      [secondUser, secondAccount],
    ]) {
      await repository.saveConnection({
        ...connection(),
        tenantId: tenantA,
        connectedBy,
        accountId,
        oauthUserId: accountId,
      })
      await repository.saveState({
        hash: randomUUID(),
        verifierHash: 'proof',
        tenantId: tenantA,
        actorId: connectedBy,
        expiresAt: new Date(Date.now() + 60_000),
      })
      const sample = publication()
      await repository.enqueue({
        tenantId: tenantA,
        propertyId: 'shared-property',
        requestedBy: connectedBy,
        accountId,
        oauthUserId: accountId,
        connectionRevision: sample.connectionRevision,
        dedupeKey: randomUUID(),
        requestId: randomUUID(),
        caption: sample.caption,
        imageUrls: sample.imageUrls,
      })
    }
    expect((await repository.connection(tenantA, firstUser))?.accountId).toBe(firstAccount)
    expect((await repository.connection(tenantA, secondUser))?.accountId).toBe(secondAccount)
    expect(await repository.connection(tenantB, firstUser)).toBeNull()
    expect(
      (await repository.publications(tenantA, 'shared-property', firstUser)).map(
        (job) => job.accountId,
      ),
    ).toEqual([firstAccount])
    await repository.disconnect(tenantA, firstUser)
    expect(await repository.connection(tenantA, firstUser)).toBeNull()
    expect((await repository.connection(tenantA, secondUser))?.accountId).toBe(secondAccount)
    expect((await repository.publications(tenantA, 'shared-property', firstUser))[0].status).toBe(
      'CANCELLED',
    )
    expect((await repository.publications(tenantA, 'shared-property', secondUser))[0].status).toBe(
      'QUEUED',
    )
    expect(
      await prisma.instagramOAuthState.count({ where: { tenantId: tenantA, actorId: firstUser } }),
    ).toBe(0)
    expect(
      await prisma.instagramOAuthState.count({ where: { tenantId: tenantA, actorId: secondUser } }),
    ).toBe(1)
  })
  it('renews the connections that were tried longest ago before retrying a failing one', async () => {
    const expiring = (hours: number) => {
      const accountId = randomUUID()
      return {
        ...connection(),
        tenantId: tenantB,
        connectedBy: `user-${randomUUID()}`,
        accountId,
        oauthUserId: accountId,
        expiresAt: new Date(Date.now() + hours * 3600_000),
        refreshedAt: new Date(Date.now() - 50 * 86400_000),
      }
    }
    const failing = expiring(24)
    const healthy = expiring(48)
    await prisma.instagramConnection.createMany({ data: [failing, healthy] })
    const order = async () =>
      (await repository.expiringConnections())
        .filter((current) => current.tenantId === tenantB)
        .map((current) => current.accountId)

    expect(await order()).toEqual([failing.accountId, healthy.accountId])
    await repository.recordRefreshAttempt(failing)
    expect(await order()).toEqual([healthy.accountId, failing.accountId])
    await repository.recordRefreshAttempt(healthy)
    expect(await order()).toEqual([failing.accountId, healthy.accountId])
  })

  it('enforces one connection per account across tenants', async () => {
    await repository.saveConnection({
      ...connection(),
      tenantId: tenantA,
      accountId,
      oauthUserId: accountId,
    })
    await expect(
      repository.saveConnection({
        ...connection(),
        tenantId: tenantB,
        accountId,
        oauthUserId: accountId,
      }),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_CONNECTION_CONFLICT' })
    expect(await repository.connection(tenantB, connection().connectedBy)).toBeNull()
  })
  it('deduplicates concurrent requests and grants only one worker lease', async () => {
    const sample = publication()
    const imageCrops = [{ url: sample.imageUrls[0], x: 1, y: 0, zoom: 2, aspectRatio: 1.5 }]
    for (let round = 0; round < 3; round++) {
      const input = {
        tenantId: tenantA,
        propertyId: 'property-test',
        accountId,
        oauthUserId: accountId,
        connectionRevision: sample.connectionRevision,
        requestedBy: sample.requestedBy,
        dedupeKey: randomUUID(),
        requestId: randomUUID(),
        caption: sample.caption,
        imageUrls: sample.imageUrls,
        imageCrops,
      }
      const jobs = await Promise.all(Array.from({ length: 8 }, () => repository.enqueue(input)))
      expect(new Set(jobs.map((job) => job.id)).size).toBe(1)
      for (const job of jobs) expect(job.imageCrops).toEqual(imageCrops)
      expect(
        await prisma.instagramPublication.count({
          where: { tenantId: tenantA, dedupeKey: input.dedupeKey },
        }),
      ).toBe(1)
      const claimed = await Promise.all([
        repository.claim(jobs[0].id),
        repository.claim(jobs[0].id),
      ])
      expect(claimed.filter(Boolean)).toHaveLength(1)
      expect(claimed.find(Boolean)?.imageCrops).toEqual(imageCrops)
      expect(
        await repository.publications(tenantB, 'property-test', connection().connectedBy),
      ).toEqual([])
      await repository.release(claimed.find((job) => job !== null)!)
    }
  })
  it('queues a failed publication again only for a new request identifier', async () => {
    const sample = publication()
    const input = {
      tenantId: tenantA,
      propertyId: `property-${randomUUID()}`,
      accountId,
      oauthUserId: accountId,
      connectionRevision: sample.connectionRevision,
      requestedBy: sample.requestedBy,
      dedupeKey: randomUUID(),
      requestId: randomUUID(),
      caption: sample.caption,
      imageUrls: sample.imageUrls,
    }
    const queued = await repository.enqueue(input)
    await prisma.instagramPublication.update({
      where: { id: queued.id },
      data: { status: 'FAILED', lastErrorCode: 'INSTAGRAM_PROVIDER_ERROR' },
    })
    expect((await repository.enqueue(input)).status).toBe('FAILED')

    const requestId = randomUUID()
    const repeated = await Promise.all([
      repository.enqueue({ ...input, requestId }),
      repository.enqueue({ ...input, requestId }),
    ])
    expect(repeated.map((job) => job.status)).toEqual(['QUEUED', 'QUEUED'])
    expect(repeated.map((job) => job.requestId)).toEqual([requestId, requestId])
    expect(await prisma.instagramPublication.count({ where: { dedupeKey: input.dedupeKey } })).toBe(
      1,
    )
  })
  it('consumes OAuth states once and binds them to the actor and tenant', async () => {
    const hash = randomUUID()
    await repository.saveState({
      hash,
      verifierHash: 'verifier-hash',
      tenantId: tenantA,
      actorId: 'owner-a',
      expiresAt: new Date(Date.now() + 60_000),
    })
    expect(await repository.consumeState(hash, 'verifier-hash', tenantB, 'owner-a')).toBe(false)
    expect(await repository.consumeState(hash, 'verifier-hash', tenantA, 'other-owner')).toBe(false)
    const results = await Promise.all([
      repository.consumeState(hash, 'verifier-hash', tenantA, 'owner-a'),
      repository.consumeState(hash, 'verifier-hash', tenantA, 'owner-a'),
    ])
    expect(results.filter(Boolean)).toHaveLength(1)
  })
  it('does not resurrect a disconnected account during a delayed refresh', async () => {
    const saved = await repository.connection(tenantA, connection().connectedBy)
    expect(saved).not.toBeNull()
    await repository.disconnect(tenantA, connection().connectedBy)
    expect(await repository.refreshConnection(saved!)).toBe(false)
    expect(await repository.connection(tenantA, connection().connectedBy)).toBeNull()
  })
})
