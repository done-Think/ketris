import { AxiosError, type AxiosResponse } from 'axios'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/render'
import { useCreateAndPublishProperty } from '../../hooks/use-create-and-publish-property'
import { createDashboardPropertySchema } from '../../schemas/create-dashboard-property-schema'
import { buildEditPropertyFormValues } from '../../utils/build-edit-property-form-values'
import { toPropertyPayload } from '../../utils/to-property-payload'
import { editableProperty } from '../fixtures/editable-property'
import type { CreateAndPublishPropertyInput } from '../../types/dashboard-property'

const mocks = vi.hoisted(() => ({ create: vi.fn(), publish: vi.fn(), queue: vi.fn() }))
vi.mock('../../services/properties-service', () => ({
  propertiesService: { create: mocks.create, publish: mocks.publish },
}))

const saved = { ...editableProperty, id: 'new-property', locationPending: false }
const input: CreateAndPublishPropertyInput = {
  property: toPropertyPayload(
    createDashboardPropertySchema((key) => key).parse(
      buildEditPropertyFormValues(editableProperty),
    ),
  ),
  publish: true,
  instagram: { caption: 'Caption', imageUrls: ['/photo.jpg'], imageCrops: [] },
}

function renderCreateAndPublish({ withInstagram = true } = {}) {
  return renderHook(() => useCreateAndPublishProperty(withInstagram ? mocks.queue : undefined), {
    wrapper: ({ children }: { children: ReactNode }) => <TestProviders>{children}</TestProviders>,
  })
}

beforeEach(() => {
  mocks.create.mockReset().mockResolvedValue(saved)
  mocks.publish.mockReset().mockResolvedValue(saved)
  mocks.queue.mockReset().mockResolvedValue({ publication: { id: 'job' } })
})

describe('create and publish property', () => {
  it('creates, publishes and sends to Instagram in this order', async () => {
    const { result } = renderCreateAndPublish()
    let outcome: Awaited<ReturnType<typeof result.current.submit>> = null
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'queued' })
    expect(mocks.publish).toHaveBeenCalledWith('new-property')
    expect(mocks.queue).toHaveBeenCalledWith({
      propertyId: 'new-property',
      input: { ...input.instagram, requestId: expect.any(String) },
    })
    expect(mocks.create.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.publish.mock.invocationCallOrder[0],
    )
    expect(mocks.publish.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.queue.mock.invocationCallOrder[0],
    )
  })

  it('creates the property once when submitted twice at the same time', async () => {
    const { result } = renderCreateAndPublish()
    await act(async () => {
      await Promise.all([result.current.submit(input), result.current.submit(input)])
    })
    expect(mocks.create).toHaveBeenCalledOnce()
  })

  it('tells the page when the website publication needs a subscription', async () => {
    mocks.publish.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 402, data: { error: { code: 'SUBSCRIPTION_REQUIRED' } } },
    })
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({
      property: saved,
      website: 'failed',
      websiteErrorCode: 'SUBSCRIPTION_REQUIRED',
      instagram: 'skipped',
    })
  })

  it('ends the flow after the website publication fails, without creating the property again', async () => {
    mocks.publish.mockRejectedValueOnce(new Error('website validation failed'))
    const { result } = renderCreateAndPublish()
    const outcomes: unknown[] = []
    await act(async () => {
      outcomes.push(await result.current.submit(input))
      outcomes.push(await result.current.submit(input))
    })
    expect(outcomes).toEqual([{ property: saved, website: 'failed', instagram: 'skipped' }, null])
    expect(result.current.resumableProperty).toBeNull()
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.queue).not.toHaveBeenCalled()
  })

  it('sends to Instagram again with the same request after a failure, without publishing again', async () => {
    mocks.queue.mockRejectedValueOnce(new Error('provider unavailable'))
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'retryable' })
    expect(result.current.resumableProperty).toEqual(saved)
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'queued' })
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.publish).toHaveBeenCalledOnce()
    const [first, second] = mocks.queue.mock.calls.map(([request]) => request.input.requestId)
    expect(first).toEqual(expect.any(String))
    expect(second).toBe(first)
  })

  it('starts a new Instagram request when the repeated request had already failed', async () => {
    mocks.queue.mockResolvedValueOnce({ publication: { id: 'job', status: 'FAILED' } })
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'retryable' })
    expect(result.current.resumableProperty).toEqual(saved)
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'queued' })
    const [first, second] = mocks.queue.mock.calls.map(([request]) => request.input.requestId)
    expect(second).not.toBe(first)
    expect(mocks.create).toHaveBeenCalledOnce()
  })

  it('creates a draft without generating a request identifier', async () => {
    const randomUUID = vi.spyOn(crypto, 'randomUUID')
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.submit({ ...input, publish: false, instagram: null })
    })
    expect(outcome).toEqual({ property: saved, website: 'draft', instagram: 'skipped' })
    expect(randomUUID).not.toHaveBeenCalled()
    randomUUID.mockRestore()
  })

  it('keeps the created property when the request identifier cannot be generated', async () => {
    const randomUUID = vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(() => {
      throw new TypeError('crypto.randomUUID is not available')
    })
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'retryable' })
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'queued' })
    expect(mocks.create).toHaveBeenCalledOnce()
    randomUUID.mockRestore()
  })

  it('reports the property as published when the website step already ran', async () => {
    mocks.queue.mockRejectedValueOnce(new Error('provider unavailable'))
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      await result.current.submit(input)
      outcome = await result.current.submit({ ...input, publish: false, instagram: null })
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'skipped' })
    expect(mocks.publish).toHaveBeenCalledOnce()
  })

  it('ends the flow when the Instagram request is rejected', async () => {
    const response = { status: 409, data: { code: 'INSTAGRAM_RECONNECT_REQUIRED' } }
    mocks.queue.mockRejectedValueOnce(
      new AxiosError(
        'conflict',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        response as AxiosResponse,
      ),
    )
    const { result } = renderCreateAndPublish()
    const outcomes: unknown[] = []
    await act(async () => {
      outcomes.push(await result.current.submit(input))
      outcomes.push(await result.current.submit(input))
    })
    expect(outcomes).toEqual([{ property: saved, website: 'published', instagram: 'failed' }, null])
    expect(result.current.resumableProperty).toBeNull()
    expect(mocks.queue).toHaveBeenCalledOnce()
  })

  it('ignores another submit after every step succeeded', async () => {
    const { result } = renderCreateAndPublish()
    let outcome: unknown
    await act(async () => {
      await result.current.submit(input)
      outcome = await result.current.submit(input)
    })
    expect(outcome).toBeNull()
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.queue).toHaveBeenCalledOnce()
  })

  it('skips Instagram when the page has no Instagram publication', async () => {
    const { result } = renderCreateAndPublish({ withInstagram: false })
    let outcome: unknown
    await act(async () => {
      outcome = await result.current.submit(input)
    })
    expect(outcome).toEqual({ property: saved, website: 'published', instagram: 'skipped' })
    expect(mocks.queue).not.toHaveBeenCalled()
  })

  it('allows a new attempt after the creation itself fails', async () => {
    mocks.create.mockRejectedValueOnce(new Error('invalid property'))
    const { result } = renderCreateAndPublish()
    await act(async () => {
      await expect(result.current.submit(input)).rejects.toThrow('invalid property')
    })
    expect(result.current.isPending).toBe(false)
    await act(async () => {
      await result.current.submit(input)
    })
    expect(mocks.create).toHaveBeenCalledTimes(2)
  })
})
