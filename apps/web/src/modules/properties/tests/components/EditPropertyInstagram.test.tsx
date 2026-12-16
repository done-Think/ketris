import { AxiosError, type AxiosResponse } from 'axios'
import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditPropertyForm } from '../../components/EditPropertyForm'
import type { PropertyInstagramReviewSlotProps } from '../../types/instagram'
import type { Property } from '../../types/property'
import { editableProperty } from '../fixtures/editable-property'

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  queue: vi.fn(),
  push: vi.fn(),
  snackbar: vi.fn(),
}))
vi.mock('../../hooks/use-properties', () => ({
  useUpdateProperty: () => ({ mutateAsync: mocks.update, isPending: false }),
  usePropertyMediaUploadsPending: () => false,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { role: 'OWNER', tenantId: 'tenant-1' } }),
}))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.snackbar }) }))
vi.mock('../../components/CreatePropertyStepFields', () => ({
  CreatePropertyStepFields: ({
    renderInstagramReview,
  }: {
    renderInstagramReview?: (props: PropertyInstagramReviewSlotProps) => ReactNode
  }) => renderInstagramReview?.({ websiteSelected: false } as PropertyInstagramReviewSlotProps),
}))
vi.mock('../../utils/build-edit-property-form-values', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../utils/build-edit-property-form-values')>()
  return {
    buildEditPropertyFormValues: (property: Property) => ({
      ...actual.buildEditPropertyFormValues(property),
      instagramEnabled: true,
      instagramCaption: 'Confirmed caption',
      instagramImageUrls: ['/photo.jpg'],
      instagramImageCrops: [
        { url: '/photo.jpg', x: 1, y: 0, zoom: 2 },
        { url: '/other.jpg', x: 0, y: 0, zoom: 1 },
      ],
      media: [{ url: '/photo.jpg' }],
    }),
  }
})

const publishedProperty: Property = { ...editableProperty, status: 'PUBLISHED' }
const detail = { pathname: '/dashboard/properties/[id]', params: { id: editableProperty.id } }

function renderForm(property: Property = publishedProperty) {
  const { container } = render(
    <EditPropertyForm
      property={property}
      queueInstagramPublication={mocks.queue}
      renderInstagramReview={({ websiteSelected, websiteRequirement }) => (
        <span>{`instagram review website ${websiteSelected} ${websiteRequirement}`}</span>
      )}
    />,
  )
  return container.querySelector('form')!
}

function requestError(status: number) {
  return new AxiosError('request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    status,
    data: {},
  } as AxiosResponse)
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
  vi.clearAllMocks()
  mocks.update.mockImplementation(async () => publishedProperty)
  mocks.queue.mockResolvedValue({ publication: { status: 'QUEUED' } })
})
afterEach(() => vi.unstubAllGlobals())

describe('Instagram publication when editing a property', () => {
  it('shows the Instagram review enabled only for a property published on the website', () => {
    renderForm()
    expect(screen.getByText('instagram review website true published')).toBeInTheDocument()
  })

  it('shows the Instagram review disabled for a draft property', () => {
    renderForm(editableProperty)
    expect(screen.getByText('instagram review website false published')).toBeInTheDocument()
  })

  it('saves the property before requesting the confirmed Instagram post', async () => {
    fireEvent.submit(renderForm())
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.queue).toHaveBeenCalledWith({
      propertyId: editableProperty.id,
      input: {
        caption: 'Confirmed caption',
        imageUrls: ['/photo.jpg'],
        imageCrops: [{ url: '/photo.jpg', x: 1, y: 0, zoom: 2 }],
        requestId: expect.any(String),
      },
    })
    expect(mocks.update.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.queue.mock.invocationCallOrder[0],
    )
    expect(mocks.snackbar).toHaveBeenCalledWith(
      'Publicação no Instagram registrada. Acompanhe o resultado no detalhe do imóvel.',
      { variant: 'info' },
    )
  })

  it('saves a draft property without sending to Instagram', async () => {
    fireEvent.submit(renderForm(editableProperty))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.update).toHaveBeenCalledOnce()
    expect(mocks.queue).not.toHaveBeenCalled()
  })

  it('does not send to Instagram when saving the property fails', async () => {
    mocks.update.mockRejectedValue(requestError(500))
    fireEvent.submit(renderForm())
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(expect.any(String), { variant: 'error' }),
    )
    expect(mocks.queue).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it.each([
    ['a network failure', new Error('provider unavailable')],
    ['a rate limit (429)', requestError(429)],
    ['a server error (503)', requestError(503)],
  ])('keeps the form open and repeats the same request after %s', async (_, failure) => {
    mocks.queue.mockRejectedValueOnce(failure)
    const form = renderForm()
    fireEvent.submit(form)
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(
        'O imóvel foi atualizado. Não foi possível registrar a publicação no Instagram. Tente de novo.',
        { variant: 'warning' },
      ),
    )
    expect(mocks.push).not.toHaveBeenCalled()

    fireEvent.submit(form)
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.queue).toHaveBeenCalledTimes(2)
    expect(mocks.queue.mock.calls[1][0].input.requestId).toBe(
      mocks.queue.mock.calls[0][0].input.requestId,
    )
  })

  it.each(['FAILED', 'CANCELLED'])(
    'sends a new request after the previous attempt ended %s',
    async (status) => {
      mocks.queue.mockResolvedValueOnce({ publication: { status } })
      const form = renderForm()
      fireEvent.submit(form)
      await waitFor(() => expect(mocks.queue).toHaveBeenCalledOnce())
      expect(mocks.push).not.toHaveBeenCalled()

      fireEvent.submit(form)
      await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
      expect(mocks.queue.mock.calls[1][0].input.requestId).not.toBe(
        mocks.queue.mock.calls[0][0].input.requestId,
      )
    },
  )

  it('opens the property when Instagram rejects the request', async () => {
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
    fireEvent.submit(renderForm())
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(detail))
    expect(mocks.snackbar).toHaveBeenCalledWith(
      'O imóvel foi atualizado. Não foi possível registrar a publicação no Instagram; tente pelo detalhe do imóvel.',
      { variant: 'warning' },
    )
    expect(mocks.snackbar).toHaveBeenCalledWith('Imóvel atualizado com sucesso.', {
      variant: 'success',
    })
  })
})
