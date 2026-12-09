import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupUser } from '@/test/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PropertyInstagramPanel } from '../../components/PropertyInstagramPanel'
import { dashboardProperties } from '../fixtures/dashboard-properties'
import type { InstagramPublicationState } from '@shared/types/instagram'

const mocks = vi.hoisted(() => ({
  role: 'AGENT',
  publications: [] as InstagramPublicationState[],
  connection: vi.fn(),
  refetch: vi.fn(),
  queue: vi.fn(),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { role: mocks.role } }) }))
vi.mock('@shared/hooks/use-instagram', () => ({
  useInstagramConnection: mocks.connection,
  useInstagramPublications: () => ({
    data: { publications: mocks.publications },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: mocks.refetch,
  }),
}))
vi.mock('@shared/components/integrations/InstagramConnectionCard', () => ({
  InstagramConnectionCard: () => null,
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
vi.mock('@shared/lib/api/instagram-service', () => ({ instagramService: { queue: mocks.queue } }))

const property = { ...dashboardProperties[0], apiStatus: 'PUBLISHED' as const }
const photoUrls = [...new Set(property.media.map((photo) => photo.url))]
beforeEach(() => {
  mocks.role = 'AGENT'
  mocks.publications = []
  mocks.refetch.mockReset().mockResolvedValue({})
  mocks.queue.mockReset().mockResolvedValue({ publication: { id: 'reposted' } })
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

describe('Personal Instagram publication panel', () => {
  function loadPhoto(photo: HTMLElement, width = 1200, height = 900) {
    Object.defineProperties(photo, {
      naturalWidth: { configurable: true, value: width },
      naturalHeight: { configurable: true, value: height },
    })
    fireEvent.load(photo)
  }

  async function openReview() {
    const user = setupUser()
    render(<PropertyInstagramPanel property={property} />)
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
      property.id,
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
      property.id,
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
      property.id,
      expect.objectContaining({ imageUrls: [photoUrls[1], photoUrls[0], photoUrls[2]] }),
    )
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
        propertyId: property.id,
        accountId: 'current-account',
        status: 'PUBLISHED',
        permalink: 'https://www.instagram.com/p/removed/',
        errorCode: 'INSTAGRAM_MEDIA_UNAVAILABLE',
        createdAt: new Date().toISOString(),
      },
    ]
    render(<PropertyInstagramPanel property={property} />)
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
      property.id,
      expect.objectContaining({ imageUrls: expect.any(Array), caption: expect.any(String) }),
    )
  })
  it.each(['INSTAGRAM_CHECK_FAILED', 'INSTAGRAM_RECONNECT_REQUIRED', 'INSTAGRAM_CHECK_PENDING'])(
    'does not release reposting when verification fails: %s',
    async (errorCode) => {
      mocks.publications = [
        {
          id: 'uncertain-post',
          propertyId: property.id,
          accountId: 'current-account',
          status: 'PUBLISHED',
          permalink: 'https://www.instagram.com/p/example/',
          errorCode,
          createdAt: new Date().toISOString(),
        },
      ]
      render(<PropertyInstagramPanel property={property} />)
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
    render(<PropertyInstagramPanel property={property} />)
    expect(screen.getByRole('button', { name: 'Revisar publicação no Instagram' })).toBeEnabled()
  })

  it('hides publication controls from renters', () => {
    mocks.role = 'RENTER'
    const { container } = render(<PropertyInstagramPanel property={property} />)
    expect(container).toBeEmptyDOMElement()
    expect(mocks.connection).not.toHaveBeenCalled()
  })

  it('preserves old-account history and allows reviewing for the new account', async () => {
    mocks.publications = [
      {
        id: 'old-post',
        propertyId: property.id,
        accountId: 'old-account',
        status: 'PUBLISHED',
        permalink: 'https://www.instagram.com/p/old/',
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    render(<PropertyInstagramPanel property={property} />)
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
        propertyId: property.id,
        accountId: 'current-account',
        status: 'VERIFYING',
        permalink: null,
        errorCode: null,
        createdAt: new Date().toISOString(),
      },
    ]
    render(<PropertyInstagramPanel property={property} />)
    expect(
      screen.queryByRole('button', { name: 'Revisar publicação no Instagram' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })
})
