import { AxiosError, type AxiosResponse } from 'axios'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CreatePropertyDashboardPage } from '../../components/CreatePropertyDashboardPage'
import { editableProperty } from '../fixtures/editable-property'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  publish: vi.fn(),
  queue: vi.fn(),
  push: vi.fn(),
  snackbar: vi.fn(),
}))
vi.mock('../../hooks/use-properties', () => ({
  useCreateProperty: () => ({ mutateAsync: mocks.create, isPending: false }),
  usePublishProperty: () => ({ mutateAsync: mocks.publish, isPending: false }),
  usePropertyMediaUploadsPending: () => false,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { role: 'OWNER', tenantId: 'tenant-1' } }),
}))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.snackbar }) }))
vi.mock('../../components/CreatePropertyStepFields', () => ({
  CreatePropertyStepFields: () => null,
}))
vi.mock('../../schemas/create-dashboard-property-schema', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../schemas/create-dashboard-property-schema')>()
  const { editableProperty } = await import('../fixtures/editable-property')
  const { buildEditPropertyFormValues } =
    await import('../../utils/build-edit-property-form-values')
  return {
    ...actual,
    createDashboardPropertyDefaultValues: {
      ...buildEditPropertyFormValues(editableProperty),
      publishingOptions: ['publishAfterReview'],
      instagramEnabled: true,
      instagramCaption: 'Confirmed caption',
      instagramImageUrls: ['/photo.jpg'],
      instagramImageCrops: [{ url: '/photo.jpg', x: 1, y: 0, zoom: 2 }],
      media: [{ url: '/photo.jpg' }],
    },
  }
})

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
  vi.clearAllMocks()
  mocks.create.mockResolvedValue({ id: 'new-property' })
  mocks.publish.mockResolvedValue({ id: 'new-property', status: 'PUBLISHED' })
  mocks.queue.mockResolvedValue({ publication: { id: 'job' } })
})
afterEach(() => vi.unstubAllGlobals())

describe('Property website publication independent of Instagram', () => {
  function renderPage() {
    const { container } = render(
      <CreatePropertyDashboardPage queueInstagramPublication={mocks.queue} />,
    )
    return container.querySelector('form')!
  }
  const detail = { pathname: '/dashboard/properties/[id]', params: { id: 'new-property' } }

  it('publishes on the website before requesting the confirmed Instagram post', async () => {
    fireEvent.submit(renderPage())
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.publish).toHaveBeenCalledWith('new-property')
    expect(mocks.queue).toHaveBeenCalledWith({
      propertyId: 'new-property',
      input: {
        caption: 'Confirmed caption',
        imageUrls: ['/photo.jpg'],
        imageCrops: [{ url: '/photo.jpg', x: 1, y: 0, zoom: 2 }],
        requestId: expect.any(String),
      },
    })
    expect(mocks.publish.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.queue.mock.invocationCallOrder[0],
    )
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerUserId: null,
        type: 'house',
        purpose: 'BOTH',
        listing: expect.objectContaining({
          negotiationTerms: editableProperty.listing.negotiationTerms,
        }),
      }),
    )
  })

  it('keeps the form open and continues the Instagram request when it was rejected', async () => {
    mocks.queue.mockRejectedValueOnce(new Error('provider unavailable'))
    const form = renderPage()
    fireEvent.submit(form)
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(
        expect.stringContaining('O imóvel foi publicado no site.'),
        { variant: 'warning' },
      ),
    )
    expect(mocks.push).not.toHaveBeenCalled()
    expect(await screen.findByText(/O imóvel já foi salvo/)).toBeInTheDocument()

    fireEvent.submit(form)
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.publish).toHaveBeenCalledOnce()
    expect(mocks.queue).toHaveBeenCalledTimes(2)
    expect(mocks.queue.mock.calls[1][0].input.requestId).toBe(
      mocks.queue.mock.calls[0][0].input.requestId,
    )
  })

  it('opens the published property when Instagram rejects the request', async () => {
    const response = { status: 409, data: { code: 'INSTAGRAM_RECONNECT_REQUIRED' } }
    mocks.queue.mockRejectedValue(
      new AxiosError(
        'conflict',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        response as AxiosResponse,
      ),
    )
    fireEvent.submit(renderPage())
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.queue).toHaveBeenCalledOnce()
    expect(mocks.snackbar).toHaveBeenCalledWith(
      expect.stringContaining('tente pelo detalhe do imóvel'),
      { variant: 'warning' },
    )
    expect(mocks.snackbar).toHaveBeenCalledWith('Imóvel cadastrado com sucesso.', {
      variant: 'success',
    })
  })

  it('opens the saved property without sending to Instagram when website publication fails', async () => {
    mocks.publish.mockRejectedValue(new Error('website validation failed'))
    fireEvent.submit(renderPage())
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.queue).not.toHaveBeenCalled()
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.snackbar).toHaveBeenCalledWith(expect.stringContaining('O imóvel foi salvo'), {
      variant: 'warning',
    })
  })
})

describe('Property creation blocked by the plan', () => {
  it('explains the plan limit and stays on the form', async () => {
    mocks.create.mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: { code: 'PLAN_LIMIT_REACHED' } } },
    })
    const { container } = render(<CreatePropertyDashboardPage />)
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith('A conta atingiu o limite de imóveis do plano.', {
        variant: 'error',
      }),
    )
    expect(mocks.publish).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
