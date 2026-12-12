import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InstagramPropertyPanel } from '../../components/InstagramPropertyPanel'
import type { InstagramPublicationState } from '../../types/instagram'
import { loadPhoto, openReview, property } from '../fixtures/instagram-property-panel'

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

describe('Instagram property panel requests', () => {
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
})
