import { createHmac, randomUUID } from 'node:crypto'
import { DeleteObjectsCommand } from '@aws-sdk/client-s3'
import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { GET as runCron } from '@/app/api/cron/instagram/route'
import { POST as deauthorize } from '@/app/api/instagram/deauthorize/route'
import { POST as requestDataDeletion } from '@/app/api/instagram/data-deletion/route'
import { GET as deletionStatus } from '@/app/api/instagram/deletion-status/route'
import { SweepInstagramDeletionsUseCase } from '../../application/use-cases/sweep-instagram-deletions.use-case'
import { PrismaInstagramRepository } from '../../infrastructure/prisma-instagram.repository'
import { S3InstagramMedia } from '../../infrastructure/s3-instagram-media'
import { configureInstagramTestEnv } from '../fixtures/environment'
import { connection, publication } from '../fixtures/instagram'
import { createInstagramProperty, createInstagramUser } from '../fixtures/instagram-records'
import { versionedBucket } from '../fixtures/versioned-bucket'
import type { StoredVersion } from '../fixtures/versioned-bucket'

const send = vi.hoisted(() => vi.fn())
vi.mock('@server/shared/storage/s3-client', () => ({
  getS3Client: () => ({ send }),
  getUploadsBucketName: () => 'test-bucket',
  shouldUseLocalUploadsStorage: () => false,
}))

const repository = new PrismaInstagramRepository()
const tenantId = `instagram-deletion-${randomUUID()}`
const accounts: string[] = []
const codes: string[] = []
let propertyId = ''

type Account = { id: string; user: string; legacyJob: string; currentJob: string }

async function storedPublication(account: string, user: string) {
  const sample = publication()
  const job = await repository.enqueue({
    tenantId,
    propertyId,
    accountId: account,
    oauthUserId: account,
    connectionRevision: sample.connectionRevision,
    requestedBy: user,
    dedupeKey: randomUUID(),
    requestId: randomUUID(),
    caption: sample.caption,
    imageUrls: sample.imageUrls,
  })
  return job.id
}

async function seedAccount(): Promise<Account> {
  const id = randomUUID()
  accounts.push(id)
  const user = await createInstagramUser(tenantId)
  await repository.saveConnection({
    ...connection(),
    tenantId,
    connectedBy: user,
    accountId: id,
    oauthUserId: id,
  })
  const legacyJob = await storedPublication(id, user)
  const currentJob = await storedPublication(id, user)
  await prisma.instagramPublication.update({
    where: { id: legacyJob },
    data: { preparedKeys: [`properties/${tenantId}/instagram/${legacyJob}/0.jpg`] },
  })
  await prisma.instagramPublication.update({
    where: { id: currentJob },
    data: { preparedKeys: [`instagram/${tenantId}/${currentJob}/run-a/0.jpg`] },
  })
  return { id, user, legacyJob, currentJob }
}

function accountCopies({ legacyJob, currentJob }: Account): StoredVersion[] {
  return [
    { Key: `properties/${tenantId}/instagram/${legacyJob}/0.jpg`, VersionId: 'a' },
    { Key: `properties/${tenantId}/instagram/${legacyJob}/0.jpg`, VersionId: 'b' },
    { Key: `properties/${tenantId}/instagram/${legacyJob}/1.jpg`, VersionId: 'partial-upload' },
    { Key: `instagram/${tenantId}/${currentJob}/run-a/0.jpg`, VersionId: 'c' },
    { Key: `instagram/${tenantId}/${currentJob}/run-a/0.jpg`, VersionId: 'd', marker: true },
    { Key: `instagram/${tenantId}/${currentJob}/run-b/0.jpg`, VersionId: 'unrecorded-run' },
  ]
}

function signedRequest(userId: string) {
  const payload = Buffer.from(
    JSON.stringify({
      algorithm: 'HMAC-SHA256',
      user_id: userId,
      issued_at: Math.floor(Date.now() / 1000),
    }),
  ).toString('base64url')
  return `${createHmac('sha256', 'test-app-secret').update(payload).digest('base64url')}.${payload}`
}

async function metaCallback(route: typeof requestDataDeletion, account: string) {
  const body = new FormData()
  body.set('signed_request', signedRequest(account))
  return route(
    new NextRequest('https://ketris.example/api/instagram/data-deletion', { method: 'POST', body }),
  )
}

async function receiptFor(account: string) {
  const response = await metaCallback(requestDataDeletion, account)
  expect(response.status).toBe(200)
  const body = (await response.json()) as { url: string; confirmation_code: string }
  expect(new URL(body.url).searchParams.get('receipt')).toBe(body.confirmation_code)
  return body.confirmation_code
}

async function statusOf(receipt: string) {
  const response = await deletionStatus(
    new NextRequest(`https://ketris.example/api/instagram/deletion-status?receipt=${receipt}`),
  )
  return { status: response.status, body: await response.json() }
}

async function makeDue(code: string) {
  await prisma.instagramDeletionRequest.update({
    where: { code },
    data: { sweepAfter: new Date(Date.now() - 60_000) },
  })
}

function sweeper() {
  const failures = { report: vi.fn() }
  const sweep = new SweepInstagramDeletionsUseCase(repository, new S3InstagramMedia(), failures)
  return { failures, run: () => sweep.execute(Date.now() + 30_000) }
}

function keysOf(bucket: StoredVersion[]) {
  return bucket.map(({ Key, VersionId }) => `${Key}@${VersionId}`).sort()
}

async function rowsOf(account: string) {
  return {
    connections: await prisma.instagramConnection.count({ where: { oauthUserId: account } }),
    publications: await prisma.instagramPublication.count({ where: { oauthUserId: account } }),
  }
}

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Instagram deletion', slug: tenantId } })
  propertyId = await createInstagramProperty(tenantId, await createInstagramUser(tenantId))
})
afterAll(async () => {
  await prisma.instagramDeletionRequest.deleteMany({
    where: { OR: [{ oauthUserId: { in: accounts } }, { code: { in: codes } }] },
  })
  await prisma.tenant.deleteMany({ where: { id: tenantId } })
})
beforeEach(() => {
  configureInstagramTestEnv()
  vi.stubEnv('CRON_SECRET', 'cron-secret')
  send.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

describe('Meta data deletion with a real PostgreSQL repository', () => {
  it('erases every account copy at once and completes only after the delayed final sweep', async () => {
    const deleted = await seedAccount()
    const kept = await seedAccount()
    const bucket = versionedBucket(send, [
      ...accountCopies(deleted),
      { Key: `instagram/${tenantId}/${kept.currentJob}/run-a/0.jpg`, VersionId: 'kept' },
      { Key: `properties/${tenantId}/photo.jpg`, VersionId: 'original' },
    ])

    const code = await receiptFor(deleted.id)
    codes.push(code)

    expect(keysOf(bucket)).toEqual(
      [
        `instagram/${tenantId}/${kept.currentJob}/run-a/0.jpg@kept`,
        `properties/${tenantId}/photo.jpg@original`,
      ].sort(),
    )
    const deletions = send.mock.calls.flatMap(([command]) =>
      command instanceof DeleteObjectsCommand ? (command.input.Delete?.Objects ?? []) : [],
    )
    expect(deletions.every((object) => object.VersionId)).toBe(true)
    expect(await rowsOf(deleted.id)).toEqual({ connections: 0, publications: 0 })
    expect(await rowsOf(kept.id)).toEqual({ connections: 1, publications: 2 })
    expect((await statusOf(code)).body).toMatchObject({
      confirmation_code: code,
      status: 'pending',
      completed_at: null,
    })

    await sweeper().run()
    expect((await statusOf(code)).body.status).toBe('pending')

    await makeDue(code)
    await sweeper().run()

    const status = await statusOf(code)
    expect(status.body).toMatchObject({ status: 'completed', completed_at: expect.any(String) })
    expect(JSON.stringify(status.body)).not.toContain(deleted.id)
    expect(await prisma.instagramDeletionRequest.findUnique({ where: { code } })).toMatchObject({
      status: 'COMPLETED',
      oauthUserId: null,
      preparedKeys: [],
      prefixes: [],
    })
  })

  it('erases a late upload that finished after the immediate cleanup without compensation', async () => {
    const account = await seedAccount()
    const bucket = versionedBucket(send, accountCopies(account))
    const code = await receiptFor(account.id)
    codes.push(code)
    const lateUpload = `instagram/${tenantId}/${account.currentJob}/run-late/0.jpg`
    bucket.push({ Key: lateUpload, VersionId: 'late' })

    await sweeper().run()
    expect(keysOf(bucket)).toEqual([`${lateUpload}@late`])
    expect((await statusOf(code)).body.status).toBe('pending')

    await makeDue(code)
    await sweeper().run()

    expect(bucket).toEqual([])
    expect((await statusOf(code)).body.status).toBe('completed')
  })

  it('finishes every remaining step after the process stopped right after the fence', async () => {
    const account = await seedAccount()
    const bucket = versionedBucket(send, accountCopies(account))
    const storage = send.getMockImplementation()
    send.mockRejectedValue(new Error('process stopped'))

    const code = await receiptFor(account.id)
    codes.push(code)

    expect(await rowsOf(account.id)).toEqual({ connections: 0, publications: 2 })
    expect(bucket).toHaveLength(accountCopies(account).length)
    expect((await statusOf(code)).body.status).toBe('pending')

    send.mockImplementation(storage!)
    await makeDue(code)
    await sweeper().run()

    expect(bucket).toEqual([])
    expect(await rowsOf(account.id)).toEqual({ connections: 0, publications: 0 })
    expect((await statusOf(code)).body.status).toBe('completed')
  })

  it('keeps the request pending after a failed final sweep and completes it on the next run', async () => {
    const account = await seedAccount()
    const bucket = versionedBucket(send, accountCopies(account))
    const code = await receiptFor(account.id)
    codes.push(code)
    bucket.push({
      Key: `instagram/${tenantId}/${account.currentJob}/run-late/0.jpg`,
      VersionId: 'late',
    })
    const storage = send.getMockImplementation()!
    let denials = 1
    send.mockImplementation(async (command, options) => {
      if (command instanceof DeleteObjectsCommand && denials-- > 0)
        return { Errors: [{ Code: 'AccessDenied' }] }
      return storage(command, options)
    })
    await makeDue(code)

    const failed = sweeper()
    await failed.run()

    expect(await prisma.instagramDeletionRequest.findUnique({ where: { code } })).toMatchObject({
      status: 'PENDING',
      attempts: 1,
      lastErrorCode: 'INSTAGRAM_MEDIA_DELETION_FAILED',
      leaseToken: null,
      lockedUntil: expect.any(Date),
      oauthUserId: account.id,
    })
    expect(failed.failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'deletion_sweep' }),
    )

    await sweeper().run()
    expect((await statusOf(code)).body.status).toBe('pending')

    await prisma.instagramDeletionRequest.update({
      where: { code },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    })
    await sweeper().run()

    expect(bucket).toEqual([])
    expect((await statusOf(code)).body.status).toBe('completed')
  })

  it('completes a due deletion from the cron while the integration is disabled', async () => {
    const account = await seedAccount()
    const bucket = versionedBucket(send, accountCopies(account))
    const code = await receiptFor(account.id)
    codes.push(code)
    bucket.push({
      Key: `instagram/${tenantId}/${account.currentJob}/run-late/0.jpg`,
      VersionId: 'late',
    })
    await makeDue(code)
    vi.stubEnv('INSTAGRAM_ENABLED', 'false')

    const response = await runCron(
      new NextRequest('https://ketris.example/api/cron/instagram', {
        headers: { authorization: 'Bearer cron-secret' },
      }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ skipped: true, deletionFailures: 0 })
    expect(bucket).toEqual([])
    expect((await statusOf(code)).body.status).toBe('completed')
  })

  it('records one pending request when Meta calls both deletion endpoints', async () => {
    const account = await seedAccount()
    versionedBucket(send, accountCopies(account))

    expect((await metaCallback(deauthorize, account.id)).status).toBe(200)
    const code = await receiptFor(account.id)
    codes.push(code)

    expect(
      await prisma.instagramDeletionRequest.findMany({
        where: { oauthUserId: account.id },
        select: { code: true, status: true },
      }),
    ).toEqual([{ code, status: 'PENDING' }])
  })

  it('refuses new work for the Meta user while the deletion is pending', async () => {
    const account = await seedAccount()
    const request = await repository.requestDeletion(account.id)
    codes.push(request.code)
    await prisma.instagramPublication.update({
      where: { id: account.legacyJob },
      data: { status: 'FAILED' },
    })
    await prisma.instagramConnection.create({
      data: {
        ...connection(),
        tenantId,
        connectedBy: account.user,
        accountId: account.id,
        oauthUserId: account.id,
      },
    })

    await expect(
      repository.saveConnection({
        ...connection(),
        tenantId,
        connectedBy: account.user,
        accountId: account.id,
        oauthUserId: account.id,
        username: 'late-callback',
      }),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_DELETION_PENDING' })
    await expect(
      repository.retry(tenantId, account.user, account.legacyJob, randomUUID()),
    ).rejects.toMatchObject({
      code: 'INSTAGRAM_DELETION_PENDING',
    })
    const job = await repository.publication(account.currentJob)
    await expect(
      repository.enqueue({
        tenantId,
        propertyId,
        accountId: account.id,
        oauthUserId: account.id,
        connectionRevision: job!.connectionRevision,
        requestedBy: account.user,
        dedupeKey: job!.dedupeKey,
        requestId: randomUUID(),
        caption: job!.caption,
        imageUrls: job!.imageUrls,
      }),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_DELETION_PENDING' })
    await prisma.instagramPublication.update({
      where: { id: account.currentJob },
      data: { status: 'QUEUED', nextAttemptAt: new Date(Date.now() - 1000) },
    })

    expect(await repository.claim(account.currentJob)).toBeNull()
    expect((await repository.publication(account.legacyJob))?.status).toBe('FAILED')
    expect(
      (await prisma.instagramConnection.findUnique({ where: { oauthUserId: account.id } }))
        ?.username,
    ).not.toBe('late-callback')
    await prisma.instagramDeletionRequest.delete({ where: { code: request.code } })
  })

  it('lets only one sweep claim a due request and reclaims an abandoned lease', async () => {
    const account = await seedAccount()
    const request = await repository.requestDeletion(account.id)
    codes.push(request.code)
    await makeDue(request.code)

    const claims = await Promise.all([repository.claimDeletion(), repository.claimDeletion()])
    const mine = claims.filter((claim) => claim?.code === request.code)
    expect(mine).toHaveLength(1)

    await prisma.instagramDeletionRequest.update({
      where: { code: request.code },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    })
    const reclaimed = await repository.claimDeletion()
    expect(reclaimed?.code).toBe(request.code)
    expect(reclaimed?.leaseToken).not.toBe(mine[0]?.leaseToken)
    await prisma.instagramDeletionRequest.delete({ where: { code: request.code } })
  })

  it('erases completed requests after the retention period', async () => {
    const old = randomUUID()
    const recent = randomUUID()
    codes.push(old, recent)
    for (const [code, days] of [
      [old, 91],
      [recent, 10],
    ] as const)
      await prisma.instagramDeletionRequest.create({
        data: {
          code,
          status: 'COMPLETED',
          sweepAfter: new Date(),
          completedAt: new Date(Date.now() - days * 86400_000),
        },
      })

    await repository.purgeCompletedDeletions()

    expect(await prisma.instagramDeletionRequest.findUnique({ where: { code: old } })).toBeNull()
    expect(
      await prisma.instagramDeletionRequest.findUnique({ where: { code: recent } }),
    ).not.toBeNull()
    expect((await statusOf(old)).status).toBe(404)
    expect((await statusOf(recent)).body.status).toBe('completed')
  })
})
