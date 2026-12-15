import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, renderWithProviders } from '@/test/render'
import { InstagramConnectionCard } from '@modules/instagram/components/InstagramConnectionCard'

const mocks = vi.hoisted(() => ({
  role: 'OWNER',
  connection: vi.fn(),
  search: new URLSearchParams(),
}))

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { role: mocks.role, tenantId: 'tenant-a' } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => mocks.search }))
vi.mock('@modules/instagram/hooks/use-instagram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@modules/instagram/hooks/use-instagram')>()),
  useInstagramConnection: mocks.connection,
}))

beforeEach(() => {
  mocks.role = 'OWNER'
  mocks.search = new URLSearchParams()
  mocks.connection.mockReset().mockReturnValue({
    data: { configured: true, connected: false },
  })
})
afterEach(() => window.history.replaceState(null, '', '/'))

describe('Instagram connection role', () => {
  it.each(['OWNER', 'AGENT', 'PROPERTY_OWNER'])(
    'lets %s access their personal connection controls',
    (role) => {
      mocks.role = role
      renderWithProviders(<InstagramConnectionCard />)
      expect(screen.getByRole('button', { name: 'Conectar Instagram' })).toBeEnabled()
      expect(mocks.connection).toHaveBeenCalled()
    },
  )

  it.each(['ADMIN', 'RENTER'])(
    'hides the controls and does not read connection data for %s',
    (role) => {
      mocks.role = role
      const { container } = renderWithProviders(<InstagramConnectionCard />)
      expect(container).toBeEmptyDOMElement()
      expect(mocks.connection).not.toHaveBeenCalled()
    },
  )
})

describe('Instagram authorization result', () => {
  it('shows the failure, refreshes the Instagram data and removes the result from the address', async () => {
    window.history.replaceState(null, '', '/dashboard/profile?instagram=error&tab=1')
    mocks.search = new URLSearchParams('instagram=error&tab=1')
    const client = createTestQueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    renderWithProviders(<InstagramConnectionCard />, client)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível conectar ou desconectar a conta. Tente novamente.',
    )
    await waitFor(() => expect(window.location.search).toBe('?tab=1'))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['instagram-connection'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['instagram-publications'] })
  })
})
