import { createHmac, randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'
import { PrismaInstagramRepository } from '@server/instagram/infrastructure/prisma-instagram.repository'
import { configureInstagramTestEnv } from '@server/instagram/tests/fixtures/environment'
import { GET } from '../../deletion-status/route'

const repository = new PrismaInstagramRepository()
const codes: string[] = []

async function deletionCode() {
  const { code } = await repository.requestDeletion(`meta-user-${randomUUID()}`)
  codes.push(code)
  return code
}

function legacyReceipt(code: string, completedAt: string, secret = 'test-app-secret') {
  const payload = Buffer.from(JSON.stringify({ code, completedAt })).toString('base64url')
  const signature = createHmac('sha256', secret).update(`deletion:${payload}`).digest('base64url')
  return `${payload}.${signature}`
}

function statusOf(receipt: string) {
  const url = new URL('https://ketris.example/api/instagram/deletion-status')
  url.searchParams.set('receipt', receipt)
  return GET(new NextRequest(url))
}

beforeEach(() => configureInstagramTestEnv())
afterEach(() => vi.unstubAllEnvs())
afterAll(async () => {
  await prisma.instagramDeletionRequest.deleteMany({ where: { code: { in: codes } } })
})

describe('GET /api/instagram/deletion-status', () => {
  it('reports a recorded deletion as pending until the sweep completes it', async () => {
    const code = await deletionCode()
    const pending = await statusOf(code)
    expect(pending.status).toBe(200)
    expect(pending.headers.get('cache-control')).toBe('no-store')
    expect(await pending.json()).toMatchObject({
      confirmation_code: code,
      status: 'pending',
      completed_at: null,
    })

    const completedAt = new Date('2026-12-12T10:00:00.000Z')
    await prisma.instagramDeletionRequest.update({
      where: { code },
      data: { status: 'COMPLETED', completedAt },
    })
    expect(await (await statusOf(code)).json()).toMatchObject({
      status: 'completed',
      completed_at: completedAt.toISOString(),
    })
  })

  it('answers 404 for an unknown confirmation code', async () => {
    const response = await statusOf(randomUUID())
    expect(response.status).toBe(404)
    expect((await response.json()).error.code).toBe('INSTAGRAM_INVALID_RECEIPT')
  })

  it('accepts a signed receipt issued before deletion requests were recorded', async () => {
    const code = randomUUID()
    const completedAt = '2026-11-01T09:00:00.000Z'
    const response = await statusOf(legacyReceipt(code, completedAt))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      confirmation_code: code,
      status: 'completed',
      requested_at: null,
      completed_at: completedAt,
    })
  })

  it('answers 404 for a tampered, forged or missing receipt', async () => {
    const receipt = legacyReceipt(randomUUID(), '2026-11-01T09:00:00.000Z')
    const [, signature] = receipt.split('.')
    const otherPayload = Buffer.from(
      JSON.stringify({ code: randomUUID(), completedAt: '2026-11-01T09:00:00.000Z' }),
    ).toString('base64url')
    for (const value of [
      `${otherPayload}.${signature}`,
      `${receipt}x`,
      legacyReceipt(randomUUID(), '2026-11-01T09:00:00.000Z', 'forged-secret'),
      '',
    ]) {
      const response = await statusOf(value)
      expect(response.status).toBe(404)
      expect((await response.json()).error.code).toBe('INSTAGRAM_INVALID_RECEIPT')
    }
  })
})
