import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { connection, publication } from '../fixtures/instagram'
import { createInstagramProperty, createInstagramUser } from '../fixtures/instagram-records'

const repository = new PrismaInstagramRepository()
const tenantA = `instagram-test-${randomUUID()}`
const tenantB = `instagram-test-${randomUUID()}`
const accountId = `instagram-account-${randomUUID()}`
let ownerA: string
let ownerB: string
let propertyA: string
beforeAll(async () => {
  await prisma.tenant.createMany({
    data: [
      { id: tenantA, name: 'Instagram test A', slug: tenantA },
      { id: tenantB, name: 'Instagram test B', slug: tenantB },
    ],
  })
  ownerA = await createInstagramUser(tenantA)
  ownerB = await createInstagramUser(tenantB)
  propertyA = await createInstagramProperty(tenantA, ownerA)
})
afterAll(async () => {
  await prisma.instagramOAuthState.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } })
  await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } })
})

describe('Instagram persistence and concurrency', () => {
  it('keeps connections, states and queued jobs independent for users of the same tenant', async () => {
    const firstUser = await createInstagramUser(tenantA)
    const secondUser = await createInstagramUser(tenantA)
    const sharedProperty = await createInstagramProperty(tenantA, firstUser)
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
        propertyId: sharedProperty,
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
      (await repository.publications(tenantA, sharedProperty, firstUser)).map(
        (job) => job.accountId,
      ),
    ).toEqual([firstAccount])
    await repository.disconnect(tenantA, firstUser)
    expect(await repository.connection(tenantA, firstUser)).toBeNull()
    expect((await repository.connection(tenantA, secondUser))?.accountId).toBe(secondAccount)
    expect((await repository.publications(tenantA, sharedProperty, firstUser))[0].status).toBe(
      'CANCELLED',
    )
    expect((await repository.publications(tenantA, sharedProperty, secondUser))[0].status).toBe(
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
    const expiring = async (hours: number) => {
      const accountId = randomUUID()
      return {
        ...connection(),
        tenantId: tenantB,
        connectedBy: await createInstagramUser(tenantB),
        accountId,
        oauthUserId: accountId,
        expiresAt: new Date(Date.now() + hours * 3600_000),
        refreshedAt: new Date(Date.now() - 50 * 86400_000),
      }
    }
    const failing = await expiring(24)
    const healthy = await expiring(48)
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
      connectedBy: ownerA,
      accountId,
      oauthUserId: accountId,
    })
    await expect(
      repository.saveConnection({
        ...connection(),
        tenantId: tenantB,
        connectedBy: ownerB,
        accountId,
        oauthUserId: accountId,
      }),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_CONNECTION_CONFLICT' })
    expect(await repository.connection(tenantB, ownerB)).toBeNull()
  })
  it('deduplicates concurrent requests and grants only one worker lease', async () => {
    const sample = publication()
    const imageCrops = [{ url: sample.imageUrls[0], x: 1, y: 0, zoom: 2, aspectRatio: 1.5 }]
    for (let round = 0; round < 3; round++) {
      const input = {
        tenantId: tenantA,
        propertyId: propertyA,
        accountId,
        oauthUserId: accountId,
        connectionRevision: sample.connectionRevision,
        requestedBy: ownerA,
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
      expect(await repository.publications(tenantB, propertyA, ownerA)).toEqual([])
      await repository.release(claimed.find((job) => job !== null)!)
    }
  })
  it('queues a failed publication again only for a new request identifier', async () => {
    const sample = publication()
    const input = {
      tenantId: tenantA,
      propertyId: await createInstagramProperty(tenantA, ownerA),
      accountId,
      oauthUserId: accountId,
      connectionRevision: sample.connectionRevision,
      requestedBy: ownerA,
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
      actorId: ownerA,
      expiresAt: new Date(Date.now() + 60_000),
    })
    expect(await repository.consumeState(hash, 'verifier-hash', tenantB, ownerA)).toBe(false)
    expect(await repository.consumeState(hash, 'verifier-hash', tenantA, 'other-owner')).toBe(false)
    const results = await Promise.all([
      repository.consumeState(hash, 'verifier-hash', tenantA, ownerA),
      repository.consumeState(hash, 'verifier-hash', tenantA, ownerA),
    ])
    expect(results.filter(Boolean)).toHaveLength(1)
  })
  it('rejects publications, connections and states tied to a user or property of another tenant', async () => {
    const sample = publication()
    const foreignPublication = {
      tenantId: tenantB,
      accountId: randomUUID(),
      oauthUserId: randomUUID(),
      connectionRevision: sample.connectionRevision,
      dedupeKey: randomUUID(),
      requestId: randomUUID(),
      caption: sample.caption,
      imageUrls: sample.imageUrls,
    }
    await expect(
      repository.enqueue({ ...foreignPublication, propertyId: propertyA, requestedBy: ownerB }),
    ).rejects.toMatchObject({ code: 'P2003' })
    await expect(
      repository.enqueue({
        ...foreignPublication,
        propertyId: await createInstagramProperty(tenantB, ownerB),
        requestedBy: ownerA,
      }),
    ).rejects.toMatchObject({ code: 'P2003' })
    await expect(
      repository.saveConnection({
        ...connection(),
        tenantId: tenantB,
        connectedBy: ownerA,
        accountId: randomUUID(),
        oauthUserId: randomUUID(),
      }),
    ).rejects.toThrow()
    await expect(
      repository.saveState({
        hash: randomUUID(),
        verifierHash: 'proof',
        tenantId: tenantB,
        actorId: ownerA,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toMatchObject({ code: 'P2003' })
  })
  it('fences an active worker and new claims before a data deletion erases the copies', async () => {
    const user = await createInstagramUser(tenantA)
    const property = await createInstagramProperty(tenantA, user)
    const account = randomUUID()
    await repository.saveConnection({
      ...connection(),
      tenantId: tenantA,
      connectedBy: user,
      accountId: account,
      oauthUserId: account,
    })
    const sample = publication()
    const queued = await repository.enqueue({
      tenantId: tenantA,
      propertyId: property,
      requestedBy: user,
      accountId: account,
      oauthUserId: account,
      connectionRevision: sample.connectionRevision,
      dedupeKey: randomUUID(),
      requestId: randomUUID(),
      caption: sample.caption,
      imageUrls: sample.imageUrls,
    })
    const published = await repository.enqueue({
      tenantId: tenantA,
      propertyId: await createInstagramProperty(tenantA, user),
      requestedBy: user,
      accountId: account,
      oauthUserId: account,
      connectionRevision: sample.connectionRevision,
      dedupeKey: randomUUID(),
      requestId: randomUUID(),
      caption: sample.caption,
      imageUrls: sample.imageUrls,
    })
    await prisma.instagramPublication.update({
      where: { id: published.id },
      data: { status: 'PUBLISHED', mediaId: 'media-1' },
    })
    const worker = await repository.claim(queued.id)
    expect(worker).not.toBeNull()
    expect(await repository.holdsLease(worker!)).toBe(true)

    const request = await repository.requestDeletion(account)

    expect(await repository.holdsLease(worker!)).toBe(false)
    await expect(repository.patch(worker!, { preparedKeys: ['late.jpg'] })).rejects.toMatchObject({
      code: 'INSTAGRAM_LEASE_LOST',
    })
    expect(await repository.claim(queued.id)).toBeNull()
    expect(await repository.connection(tenantA, user)).toBeNull()
    expect((await repository.publication(queued.id))?.status).toBe('CANCELLED')
    expect((await repository.publication(published.id))?.status).toBe('PUBLISHED')
    expect(request).toMatchObject({ oauthUserId: account, status: 'PENDING' })
    expect(request.prefixes).toEqual(
      expect.arrayContaining([
        `instagram/${tenantA}/${queued.id}/`,
        `properties/${tenantA}/instagram/${queued.id}/`,
      ]),
    )
  })
  it('cleans up only the expired OAuth states', async () => {
    const expired = randomUUID()
    const valid = randomUUID()
    for (const [hash, offset] of [
      [expired, -60_000],
      [valid, 60_000],
    ] as const)
      await repository.saveState({
        hash,
        verifierHash: 'proof',
        tenantId: tenantA,
        actorId: ownerA,
        expiresAt: new Date(Date.now() + offset),
      })
    await repository.cleanupStates()
    expect(await prisma.instagramOAuthState.findUnique({ where: { hash: expired } })).toBeNull()
    expect(await prisma.instagramOAuthState.findUnique({ where: { hash: valid } })).not.toBeNull()
  })
  it('does not resurrect a disconnected account during a delayed refresh', async () => {
    const saved = await repository.connection(tenantA, ownerA)
    expect(saved).not.toBeNull()
    await repository.disconnect(tenantA, ownerA)
    expect(await repository.refreshConnection(saved!)).toBe(false)
    expect(await repository.connection(tenantA, ownerA)).toBeNull()
  })
})
