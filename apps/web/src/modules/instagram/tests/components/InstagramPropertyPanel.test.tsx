import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupUser } from '@/test/user-event'
import { renderWithProviders } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InstagramPropertyPanel } from '../../components/InstagramPropertyPanel'
import type { InstagramPropertyPanelProps, InstagramPublicationState } from '../../types/instagram'

const mocks = vi.hoisted(() => ({
  role: 'AGENT',
  publications: [] as InstagramPublicationState[],
  publicationsFailed: false,
  connection: vi.fn(),
  refetch: vi.fn(),
  queue: vi.fn(),
  retry: vi.fn(),
  snackbar: vi.fn(),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { role: mocks.role } }) }))
vi.mock('../../hooks/use-instagram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../hooks/use-instagram')>()),
  useInstagramConnection: mocks.connection,
  useInstagramPublications: () => ({
    data: { publications: mocks.publications },
    isPending: false,
    isError: mocks.publicationsFailed,
    isFetching: false,
    refetch: mocks.refetch,
  }),
}))
vi.mock('../../components/InstagramConnectionCard', () => ({
  InstagramConnectionCard: () => null,
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.snackbar }) }))
vi.mock('../../services/instagram-service', () => ({
  instagramService: { queue: mocks.queue, retry: mocks.retry },
}))

const photoUrls = ['/photos/living-room.jpg', '/photos/kitchen.jpg', '/photos/bedroom.jpg']
const property: InstagramPropertyPanelProps = {
  propertyId: 'property-1',
  published: true,
  images: photoUrls,
  caption: 'Apartment\nCentro\nR$ 2.500',
}
beforeEach(() => {
  mocks.role = 'AGENT'
  mocks.publications = []
  mocks.publicationsFailed = false
  mocks.refetch.mockReset().mockResolvedValue({})
  mocks.queue.mockReset().mockResolvedValue({ publication: { id: 'reposted' } })
  mocks.retry.mockReset().mockResolvedValue({ queued: true })
  mocks.snackbar.mockReset()
  mocks.connection.mockReset().mockReturnValue({
    data: {
      configured: true,
      connected: true,
      expired: false,
      accountId: 'current-account',
      username: 'my-account',
    },
  })
})

describe('Instagram property panel', () => {
  function loadPhoto(photo: HTMLElement, width = 1200, height = 900) {
    Object.defineProperties(photo, {
      naturalWidth: { configurable: true, value: width },
      naturalHeight: { configurable: true, value: height },
    })
    fireEvent.load(photo)
  }

  async function openReview() {
    const user = setupUser()
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    await user.click(screen.getByRole('button', { name: 'Revisar publicação no Instagram' }))
    const dialog = screen.getByRole('dialog')
    return {
      user,
      dialog,
      photos: within(dialog).getAllByRole('img'),
      confirm: within(dialog).getByRole('button', { name: 'Confirmar publicação' }),
    }
  }

  it('waits for the first photo and prepared crops before confirming on a slow connection', async () => {
    const { user, photos, confirm } = await openReview()
    expect(confirm).toBeDisabled()
    loadPhoto(photos[1])
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    expect(mocks.queue).not.toHaveBeenCalled()

    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(confirm)
    expect(mocks.queue).toHaveBeenCalledOnce()
    expect(mocks.queue).toHaveBeenCalledWith(
      property.propertyId,
      expect.objectContaining({
        imageUrls: photoUrls,
        imageCrops: photoUrls.map((url) => ({
          url,
          x: 0.5,
          y: 0.5,
          zoom: 1,
          aspectRatio: 4 / 3,
        })),
      }),
    )
  })

  it('keeps confirmation disabled for a failed or zero-size first photo until it loads', async () => {
    const { photos, confirm } = await openReview()
    loadPhoto(photos[0], 0, 0)
    fireEvent.error(photos[0])
    expect(confirm).toBeDisabled()
    expect(mocks.queue).not.toHaveBeenCalled()

    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.error(photos[0])
    expect(confirm).toBeDisabled()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
  })

  it('waits for a new first photo after reordering and submits its aspect ratio', async () => {
    const { user, dialog, photos, confirm } = await openReview()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())

    const actions = within(dialog).getByRole('group', { name: 'Foto 1 de 3' })
    await user.click(within(actions).getByRole('button', { name: 'Mover em direção ao fim' }))
    expect(confirm).toBeDisabled()
    loadPhoto(photos[1], 900, 1200)
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(confirm)
    expect(mocks.queue).toHaveBeenCalledWith(
      property.propertyId,
      expect.objectContaining({
        imageUrls: [photoUrls[1], photoUrls[0], photoUrls[2]],
        imageCrops: expect.arrayContaining(
          photoUrls.map((url) => expect.objectContaining({ url, aspectRatio: 0.8 })),
        ),
      }),
    )
  })

  it('allows confirmation after reordering photos already loaded with the same aspect ratio', async () => {
    const { user, dialog, photos, confirm } = await openReview()
    photos.forEach((photo) => loadPhoto(photo))
    await waitFor(() => expect(confirm).toBeEnabled())

    const actions = within(dialog).getByRole('group', { name: 'Foto 1 de 3' })
    await user.click(within(actions).getByRole('button', { name: 'Mover em direção ao fim' }))
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(confirm)
    expect(mocks.queue).toHaveBeenCalledWith(
      property.propertyId,
      expect.objectContaining({ imageUrls: [photoUrls[1], photoUrls[0], photoUrls[2]] }),
    )
  })

  it('sends one publication request when confirm is clicked twice', async () => {
    let resolveQueue: (value: unknown) => void = () => {}
    mocks.queue.mockReturnValue(new Promise((resolve) => (resolveQueue = resolve)))
    const { photos, confirm } = await openReview()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(mocks.queue).toHaveBeenCalled())
    expect(mocks.queue).toHaveBeenCalledOnce()
    resolveQueue({ publication: { id: 'job' } })
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(
        'Publicação no Instagram registrada. Acompanhe o resultado no detalhe do imóvel.',
        { variant: 'info' },
      ),
    )
  })

  it('sends one retry request when retry is clicked twice and shows no error', async () => {
    mocks.publications = [
      {
        id: 'failed-post',
        propertyId: property.propertyId,
        accountId: 'current-account',
        status: 'FAILED',
        permalink: null,
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    let resolveRetry: (value: unknown) => void = () => {}
    mocks.retry.mockReturnValue(new Promise((resolve) => (resolveRetry = resolve)))
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    const retry = screen.getByRole('button', { name: 'Tentar novamente' })
    fireEvent.click(retry)
    fireEvent.click(retry)
    await waitFor(() => expect(mocks.retry).toHaveBeenCalled())
    expect(mocks.retry).toHaveBeenCalledOnce()
    expect(mocks.retry).toHaveBeenCalledWith('failed-post', expect.any(String))
    resolveRetry({ queued: true })
    await waitFor(() => expect(retry).toBeEnabled())
    expect(mocks.snackbar).not.toHaveBeenCalled()
  })

  it('repeats a failed confirmation with the same request identifier', async () => {
    mocks.queue.mockRejectedValueOnce(new Error('network error'))
    const { user, photos, confirm } = await openReview()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(confirm)
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(expect.any(String), { variant: 'error' }),
    )
    await user.click(confirm)
    await waitFor(() => expect(mocks.queue).toHaveBeenCalledTimes(2))
    const [first, second] = mocks.queue.mock.calls.map(([, input]) => input.requestId)
    expect(first).toEqual(expect.any(String))
    expect(second).toBe(first)
  })

  it('lets the user refresh an active post after the status request failed', async () => {
    mocks.publicationsFailed = true
    mocks.publications = [
      {
        id: 'active-post',
        propertyId: property.propertyId,
        accountId: 'current-account',
        status: 'QUEUED',
        permalink: null,
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar status' }))
    expect(mocks.refetch).toHaveBeenCalledOnce()
  })

  it('keeps the review open and sends a new request when the repeated one had already failed', async () => {
    mocks.queue
      .mockRejectedValueOnce(new Error('response lost'))
      .mockResolvedValueOnce({ publication: { id: 'job', status: 'FAILED' } })
      .mockResolvedValueOnce({ publication: { id: 'job', status: 'QUEUED' } })
    const { user, dialog, photos, confirm } = await openReview()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(confirm)
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(expect.any(String), { variant: 'error' }),
    )
    await user.click(confirm)
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(
        'O envio anterior desta revisão terminou com falha e não foi refeito. Confirme de novo para enviar.',
        { variant: 'warning' },
      ),
    )
    expect(dialog).toBeInTheDocument()
    expect(mocks.snackbar).not.toHaveBeenCalledWith(expect.any(String), { variant: 'info' })

    await user.click(confirm)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [lost, repeated, next] = mocks.queue.mock.calls.map(([, input]) => input.requestId)
    expect(repeated).toBe(lost)
    expect(next).not.toBe(repeated)
  })

  it('uses a new request identifier for each review', async () => {
    const { user, photos, confirm } = await openReview()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(confirm)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Revisar publicação no Instagram' }))
    const reopened = screen.getByRole('dialog')
    const reopenedConfirm = within(reopened).getByRole('button', { name: 'Confirmar publicação' })
    loadPhoto(within(reopened).getAllByRole('img')[0])
    await waitFor(() => expect(reopenedConfirm).toBeEnabled())
    await user.click(reopenedConfirm)
    await waitFor(() => expect(mocks.queue).toHaveBeenCalledTimes(2))
    const [first, second] = mocks.queue.mock.calls.map(([, input]) => input.requestId)
    expect(second).not.toBe(first)
  })

  it('repeats a failed retry of the same failure with the same request identifier', async () => {
    mocks.publications = [
      {
        id: 'failed-post',
        propertyId: property.propertyId,
        accountId: 'current-account',
        status: 'FAILED',
        permalink: null,
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    mocks.retry.mockRejectedValueOnce(new Error('network error'))
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    const retry = screen.getByRole('button', { name: 'Tentar novamente' })
    fireEvent.click(retry)
    await waitFor(() =>
      expect(mocks.snackbar).toHaveBeenCalledWith(expect.any(String), { variant: 'error' }),
    )
    fireEvent.click(retry)
    await waitFor(() => expect(mocks.retry).toHaveBeenCalledTimes(2))
    expect(mocks.retry.mock.calls[1][1]).toBe(mocks.retry.mock.calls[0][1])
  })

  it('waits for loading again when reopening a review with previously prepared crops', async () => {
    const { user, dialog, photos, confirm } = await openReview()
    loadPhoto(photos[0])
    await waitFor(() => expect(confirm).toBeEnabled())
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Revisar publicação no Instagram' }))
    const reopened = screen.getByRole('dialog')
    const reopenedConfirm = within(reopened).getByRole('button', { name: 'Confirmar publicação' })
    expect(reopenedConfirm).toBeDisabled()
    loadPhoto(within(reopened).getAllByRole('img')[0])
    await waitFor(() => expect(reopenedConfirm).toBeEnabled())
  })

  it('hides unavailable links and requires a reviewed confirmation to publish again', async () => {
    mocks.publications = [
      {
        id: 'removed-post',
        propertyId: property.propertyId,
        accountId: 'current-account',
        status: 'PUBLISHED',
        permalink: 'https://www.instagram.com/p/removed/',
        errorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE',
        createdAt: new Date().toISOString(),
      },
    ]
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    expect(screen.getByText('Publicação indisponível no Instagram.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver publicação' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Publicar novamente' }))
    expect(mocks.queue).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Confira sua conta antes de confirmar um novo envio para evitar duplicações.',
    )
    expect(screen.getByRole('button', { name: 'Confirmar publicação' })).toBeInTheDocument()
    loadPhoto(screen.getAllByRole('img')[0])
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar publicação' }))
    expect(mocks.queue).toHaveBeenCalledWith(
      property.propertyId,
      expect.objectContaining({ imageUrls: expect.any(Array), caption: expect.any(String) }),
    )
  })
  it.each(['INSTAGRAM_CHECK_FAILED', 'INSTAGRAM_RECONNECT_REQUIRED', 'INSTAGRAM_CHECK_PENDING'])(
    'does not release reposting when verification fails: %s',
    async (errorCode) => {
      mocks.publications = [
        {
          id: 'uncertain-post',
          propertyId: property.propertyId,
          accountId: 'current-account',
          status: 'PUBLISHED',
          permalink: 'https://www.instagram.com/p/example/',
          errorCode,
          createdAt: new Date().toISOString(),
        },
      ]
      renderWithProviders(<InstagramPropertyPanel {...property} />)
      expect(screen.queryByRole('button', { name: 'Publicar novamente' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ver publicação' })).toHaveAttribute(
        'href',
        'https://www.instagram.com/p/example/',
      )
      await userEvent.click(screen.getByRole('button', { name: 'Atualizar status' }))
      expect(mocks.refetch).toHaveBeenCalledOnce()
    },
  )
  it.each(['OWNER', 'AGENT', 'PROPERTY_OWNER'])('shows the review to an eligible %s', (role) => {
    mocks.role = role
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    expect(screen.getByRole('button', { name: 'Revisar publicação no Instagram' })).toBeEnabled()
  })

  it('hides publication controls from renters', () => {
    mocks.role = 'RENTER'
    const { container } = renderWithProviders(<InstagramPropertyPanel {...property} />)
    expect(container).toBeEmptyDOMElement()
    expect(mocks.connection).not.toHaveBeenCalled()
  })

  it('preserves old-account history and allows reviewing for the new account', async () => {
    mocks.publications = [
      {
        id: 'old-post',
        propertyId: property.propertyId,
        accountId: 'old-account',
        status: 'PUBLISHED',
        permalink: 'https://www.instagram.com/p/old/',
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    expect(screen.getByRole('link', { name: 'Ver publicação' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/p/old/',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Revisar publicação no Instagram' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Revisar publicação em @my-account')
  })

  it('does not offer another confirmation for an uncertain post in the current account', () => {
    mocks.publications = [
      {
        id: 'uncertain-post',
        propertyId: property.propertyId,
        accountId: 'current-account',
        status: 'VERIFYING',
        permalink: null,
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    renderWithProviders(<InstagramPropertyPanel {...property} />)
    expect(
      screen.queryByRole('button', { name: 'Revisar publicação no Instagram' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })
})
