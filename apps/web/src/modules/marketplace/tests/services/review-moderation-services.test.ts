// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { HttpClient } from '@shared/lib/api/http-client'

import { ReceivedReviewsService } from '../../services/received-reviews-service'
import { ReviewCommentsService } from '../../services/review-comments-service'
import {
  publicReviewCommentFixture,
  publicReviewCommentsPageFixture,
  receivedReviewFixture,
  receivedReviewReplyFixture,
} from '../fixtures/review-moderation'

function mockClient() {
  return { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }
}

let http: ReturnType<typeof mockClient>
const client = () => http as unknown as HttpClient

beforeEach(() => {
  http = mockClient()
})

describe('ReviewCommentsService', () => {
  it.each([
    ['agency', '/marketplace/agencies/agency%2F1/reviews'],
    ['broker', '/marketplace/brokers/agency%2F1/reviews'],
  ] as const)('lists the public %s comments page by page', async (subject, path) => {
    const page = publicReviewCommentsPageFixture([publicReviewCommentFixture()])
    http.get.mockResolvedValue(page)

    await expect(
      new ReviewCommentsService(client()).list({
        subject,
        profileId: 'agency/1',
        page: 2,
        pageSize: 5,
      }),
    ).resolves.toEqual(page)
    expect(http.get).toHaveBeenCalledWith(path, { params: { page: 2, pageSize: 5 } })
  })

  it('reports a comment without returning anything to the reporter', async () => {
    http.post.mockResolvedValue({ received: true })
    const payload = { reason: 'PERSONAL_DATA' as const, details: 'Tem o telefone dela.' }

    await expect(
      new ReviewCommentsService(client()).report('review/1', payload),
    ).resolves.toBeUndefined()
    expect(http.post).toHaveBeenCalledWith('/marketplace/reviews/review%2F1/reports', payload)
  })
})

describe('ReceivedReviewsService', () => {
  it('lists the received reviews with the filter and the page of the panel', async () => {
    const page = { items: [receivedReviewFixture()], page: 1, pageSize: 10, total: 1 }
    http.get.mockResolvedValue(page)
    const query = { subject: 'agency', filter: 'unanswered', page: 1, pageSize: 10 } as const

    await expect(new ReceivedReviewsService(client()).list(query)).resolves.toEqual(page)
    expect(http.get).toHaveBeenCalledWith('/reviews/received', { params: query })
  })

  it('creates the reply with POST and edits it with PATCH', async () => {
    const reply = receivedReviewReplyFixture()
    http.post.mockResolvedValue({ reply })
    http.patch.mockResolvedValue({ reply: { ...reply, body: 'Corrigido.' } })
    const service = new ReceivedReviewsService(client())

    await expect(service.reply('review-1', { body: 'Obrigado!' })).resolves.toEqual(reply)
    expect(http.post).toHaveBeenCalledWith('/reviews/review-1/reply', { body: 'Obrigado!' })
    await expect(service.updateReply('review-1', { body: 'Corrigido.' })).resolves.toMatchObject({
      body: 'Corrigido.',
    })
    expect(http.patch).toHaveBeenCalledWith('/reviews/review-1/reply', { body: 'Corrigido.' })
  })

  it('sends the removal request to the moderation', async () => {
    const dispute = {
      reason: 'FAKE' as const,
      details: 'Essa pessoa nunca foi nossa cliente.',
      createdAt: '2026-12-23T15:00:00.000Z',
      decidedAt: null,
      outcome: null,
    }
    http.post.mockResolvedValue({ dispute })

    await expect(
      new ReceivedReviewsService(client()).dispute('review-1', {
        reason: 'FAKE',
        details: dispute.details,
      }),
    ).resolves.toEqual(dispute)
    expect(http.post).toHaveBeenCalledWith('/reviews/review-1/dispute', {
      reason: 'FAKE',
      details: dispute.details,
    })
  })
})
