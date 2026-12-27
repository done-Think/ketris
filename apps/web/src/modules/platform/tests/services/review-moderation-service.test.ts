// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { HttpClient } from '@shared/lib/api/http-client'

import { ReviewModerationService } from '../../services/review-moderation-service'
import {
  moderationDetailFixture,
  moderationQueueItemFixture,
  moderationQueuePageFixture,
} from '../fixtures/review-moderation'

function mockClient() {
  return { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }
}

let http: ReturnType<typeof mockClient>
const service = () => new ReviewModerationService(http as unknown as HttpClient)

beforeEach(() => {
  http = mockClient()
})

describe('ReviewModerationService', () => {
  it('lists the queue of the chosen tab and page', async () => {
    const page = moderationQueuePageFixture([moderationQueueItemFixture()])
    http.get.mockResolvedValue(page)
    const query = { status: 'decided', page: 2, pageSize: 10 } as const

    await expect(service().list(query)).resolves.toEqual(page)
    expect(http.get).toHaveBeenCalledWith('/platform/review-moderation', { params: query })
  })

  it('reads the pending count and the detail of one review', async () => {
    http.get.mockResolvedValueOnce({ pending: 4 }).mockResolvedValueOnce(moderationDetailFixture())

    await expect(service().summary()).resolves.toEqual({ pending: 4 })
    await expect(service().detail('review/1')).resolves.toMatchObject({ reviewId: 'review-1' })
    expect(http.get).toHaveBeenNthCalledWith(1, '/platform/review-moderation/summary')
    expect(http.get).toHaveBeenNthCalledWith(2, '/platform/review-moderation/review%2F1')
  })

  it('records a decision on the review', async () => {
    const result = { decision: null, moderationStatus: 'COMMENT_HIDDEN' as const }
    http.post.mockResolvedValue(result)
    const payload = {
      action: 'HIDE_COMMENT' as const,
      reason: 'PERSONAL_DATA' as const,
      note: null,
    }

    await expect(service().decide('review-1', payload)).resolves.toEqual(result)
    expect(http.post).toHaveBeenCalledWith(
      '/platform/review-moderation/review-1/decisions',
      payload,
    )
  })
})
