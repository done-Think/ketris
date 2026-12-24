'use client'

import { useRef, useState } from 'react'
import { useCreateProperty, usePublishProperty } from './use-properties'
import type {
  CreateAndPublishPropertyInput,
  CreateAndPublishPropertyProgress,
  CreateAndPublishPropertyResult,
} from '../types/dashboard-property'
import type { SavedProperty } from '../types/property'
import { getApiErrorCode } from '@shared/utils/error-message'
import { isRetryableRequestError } from '../utils/is-retryable-request-error'
import type {
  PropertyInstagramPublicationStatus,
  QueuePropertyInstagramPublication,
} from '../types/instagram'

const endedInstagramStatuses: readonly PropertyInstagramPublicationStatus[] = [
  'FAILED',
  'CANCELLED',
]

export function useCreateAndPublishProperty(
  queueInstagramPublication?: QueuePropertyInstagramPublication,
) {
  const createProperty = useCreateProperty()
  const publishProperty = usePublishProperty()
  const running = useRef(false)
  const progress = useRef<CreateAndPublishPropertyProgress | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [resumableProperty, setResumableProperty] = useState<SavedProperty | null>(null)

  async function runSteps(
    state: CreateAndPublishPropertyProgress,
    { publish, instagram }: CreateAndPublishPropertyInput,
  ): Promise<CreateAndPublishPropertyResult> {
    const { property } = state
    if (!publish)
      return {
        property,
        website: state.websitePublished ? 'published' : 'draft',
        instagram: 'skipped',
      }
    if (!state.websitePublished) {
      try {
        await publishProperty.mutateAsync(property.id)
        state.websitePublished = true
      } catch (error) {
        return {
          property,
          website: 'failed',
          websiteErrorCode: getApiErrorCode(error),
          instagram: 'skipped',
        }
      }
    }
    if (!instagram || !queueInstagramPublication)
      return { property, website: 'published', instagram: 'skipped' }
    try {
      state.instagramRequestId ??= crypto.randomUUID()
      const { publication } = await queueInstagramPublication({
        propertyId: property.id,
        input: { ...instagram, requestId: state.instagramRequestId },
      })
      if (!endedInstagramStatuses.includes(publication.status))
        return { property, website: 'published', instagram: 'queued' }
      state.instagramRequestId = null
      return { property, website: 'published', instagram: 'retryable' }
    } catch (error) {
      return {
        property,
        website: 'published',
        instagram: isRetryableRequestError(error) ? 'retryable' : 'failed',
      }
    }
  }

  async function submit(
    input: CreateAndPublishPropertyInput,
  ): Promise<CreateAndPublishPropertyResult | null> {
    if (running.current || progress.current?.done) return null
    running.current = true
    setIsPending(true)
    try {
      progress.current ??= {
        property: await createProperty.mutateAsync(input.property),
        websitePublished: false,
        instagramRequestId: null,
        done: false,
      }
      const state = progress.current
      const result = await runSteps(state, input)
      state.done = result.instagram !== 'retryable'
      setResumableProperty(state.done ? null : state.property)
      return result
    } finally {
      running.current = false
      setIsPending(false)
    }
  }

  return { submit, isPending, resumableProperty }
}
