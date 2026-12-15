import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { Property } from '@modules/properties'
import { editableProperty } from '@modules/properties/tests/fixtures/editable-property'
import { EditPropertyComposition } from '../../../[id]/edit/EditPropertyComposition'

const mocks = vi.hoisted(() => ({
  property: null as Property | null,
  connection: { connected: true, expired: false, username: 'agency' },
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { role: 'AGENT', tenantId: 'tenant-1' } }),
}))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
vi.mock('@modules/properties/hooks/use-properties', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@modules/properties/hooks/use-properties')>()),
  useProperty: () => ({ data: mocks.property, isError: false, refetch: vi.fn() }),
  useUpdateProperty: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePropertyMediaUploadsPending: () => false,
}))
vi.mock('@modules/instagram/hooks/use-instagram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@modules/instagram/hooks/use-instagram')>()),
  useInstagramConnection: () => ({ data: mocks.connection }),
  useQueueInstagramPublication: () => ({ mutateAsync: vi.fn() }),
}))

async function openPublishingStep(property: Property) {
  mocks.property = property
  renderWithProviders(<EditPropertyComposition propertyId={property.id} />)
  fireEvent.click(screen.getAllByRole('button', { name: /Publicação/ })[0])
  return screen.findByRole('checkbox', { name: 'Publicar também no Instagram' })
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
  mocks.connection = { connected: true, expired: false, username: 'agency' }
})

describe('EditPropertyComposition', () => {
  it('offers the Instagram publication in the publishing step of a published property', async () => {
    expect(await openPublishingStep({ ...editableProperty, status: 'PUBLISHED' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('asks to publish a draft on the website before sending it to Instagram', async () => {
    expect(await openPublishingStep(editableProperty)).toBeDisabled()
    expect(
      screen.getByText(
        'Publique o imóvel no site pelo detalhe do imóvel antes de enviar ao Instagram.',
      ),
    ).toBeInTheDocument()
  })

  it('asks to connect the Instagram account when the property is published', async () => {
    mocks.connection = { connected: false, expired: false, username: '' }
    expect(await openPublishingStep({ ...editableProperty, status: 'PUBLISHED' })).toBeDisabled()
    expect(
      screen.getByText('Conecte sua conta profissional no Meu Perfil para publicar no Instagram.'),
    ).toBeInTheDocument()
  })
})
