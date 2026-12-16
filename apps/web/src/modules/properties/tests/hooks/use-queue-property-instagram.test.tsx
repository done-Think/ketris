import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useQueuePropertyInstagram } from '../../hooks/use-queue-property-instagram'
import type { PropertyInstagramPost } from '../../types/instagram'

const queue = vi.fn()
const post: PropertyInstagramPost = {
  caption: 'Apartment',
  imageUrls: ['/photo.jpg'],
  imageCrops: [],
}

function requestIdOf(call: number): string {
  return queue.mock.calls[call][0].input.requestId
}

beforeEach(() => {
  queue.mockReset()
  queue.mockRejectedValueOnce(new Error('provider unavailable'))
  queue.mockResolvedValue({ publication: { status: 'QUEUED' } })
})

describe('useQueuePropertyInstagram', () => {
  it('skips the request without a post or without a queue', async () => {
    expect(await renderHook(() => useQueuePropertyInstagram(queue)).result.current('p', null)).toBe(
      'skipped',
    )
    expect(await renderHook(() => useQueuePropertyInstagram()).result.current('p', post)).toBe(
      'skipped',
    )
    expect(queue).not.toHaveBeenCalled()
  })

  it('repeats the same requestId when the same post is sent again', async () => {
    const { result } = renderHook(() => useQueuePropertyInstagram(queue))
    expect(await result.current('p', post)).toBe('retryable')
    expect(await result.current('p', { ...post, imageUrls: ['/photo.jpg'] })).toBe('queued')
    expect(requestIdOf(1)).toBe(requestIdOf(0))
  })

  it('sends a new requestId when the post changed after a temporary failure', async () => {
    const { result } = renderHook(() => useQueuePropertyInstagram(queue))
    expect(await result.current('p', post)).toBe('retryable')
    expect(await result.current('p', { ...post, caption: 'New caption' })).toBe('queued')
    expect(requestIdOf(1)).not.toBe(requestIdOf(0))
    expect(queue.mock.calls[1][0].input.caption).toBe('New caption')
  })
})
