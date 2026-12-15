'use client'

import { useRef } from 'react'
import type {
  PropertyInstagramPost,
  PropertyInstagramPublicationStatus,
  PropertyInstagramQueueResult,
  QueuePropertyInstagramPublication,
} from '../types/instagram'
import { isRetryableRequestError } from '../utils/is-retryable-request-error'

const endedInstagramStatuses: readonly PropertyInstagramPublicationStatus[] = [
  'FAILED',
  'CANCELLED',
]

export function useQueuePropertyInstagram(
  queueInstagramPublication?: QueuePropertyInstagramPublication,
) {
  const requestId = useRef<string | null>(null)
  const requestedPost = useRef<string | null>(null)

  return async function queue(
    propertyId: string,
    post: PropertyInstagramPost | null,
  ): Promise<PropertyInstagramQueueResult> {
    if (!post || !queueInstagramPublication) return 'skipped'
    const postKey = JSON.stringify(post)
    if (requestedPost.current !== postKey) requestId.current = null
    requestedPost.current = postKey
    requestId.current ??= crypto.randomUUID()
    try {
      const { publication } = await queueInstagramPublication({
        propertyId,
        input: { ...post, requestId: requestId.current },
      })
      if (!endedInstagramStatuses.includes(publication.status)) return 'queued'
      requestId.current = null
      return 'retryable'
    } catch (error) {
      return isRetryableRequestError(error) ? 'retryable' : 'failed'
    }
  }
}
