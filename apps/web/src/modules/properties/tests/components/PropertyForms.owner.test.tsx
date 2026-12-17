import { configure, screen, waitFor } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatePropertyDashboardPage } from '../../components/CreatePropertyDashboardPage'
import { EditPropertyDashboardPage } from '../../components/EditPropertyDashboardPage'
import { editableProperty } from '../fixtures/editable-property'
import { renderPropertyForm as render } from '../fixtures/property-form-render'
import { lookupPostalCode } from '../../services/postal-code-service'
import type { Property, PropertyOwnerOption } from '../../types/property'

const state = vi.hoisted(() => ({
  query: {
    data: undefined as Property | undefined,
    isError: false,
    isLoading: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  upload: vi.fn(),
  create: vi.fn(),
  publish: vi.fn(),
  update: vi.fn(),
  push: vi.fn(),
  notify: vi.fn(),
  owners: [] as PropertyOwnerOption[],
  contacts: [] as { id: string; name: string; email: string }[],
}))
vi.mock('@modules/crm/hooks/use-contacts', () => ({
  useCrmContactOptions: () => ({ data: state.contacts, isFetching: false, isError: false }),
}))
vi.mock('../../services/properties-service', () => ({
  propertiesService: { uploadMedia: state.upload },
}))
vi.mock('../../services/postal-code-service', async () => {
  const actual = await vi.importActual<typeof import('../../services/postal-code-service')>(
    '../../services/postal-code-service',
  )
  return { ...actual, lookupPostalCode: vi.fn(actual.lookupPostalCode) }
})
vi.mock('../../hooks/use-property-brokers', () => ({
  usePropertyBrokers: () => ({ data: [], isLoading: false, isError: false }),
}))
vi.mock('../../hooks/use-properties', async () => {
  const actual = await vi.importActual<typeof import('../../hooks/use-properties')>(
    '../../hooks/use-properties',
  )
  return {
    useProperty: () => state.query,
    useCreateProperty: () => ({ mutateAsync: state.create, isPending: false }),
    usePublishProperty: () => ({ mutateAsync: state.publish, isPending: false }),
    useUpdateProperty: () => ({ mutateAsync: state.update, isPending: false }),
    usePropertyOwners: () => ({ data: state.owners, isError: false, isLoading: false }),
    useUploadPropertyMediaBatch: actual.useUploadPropertyMediaBatch,
    usePropertyMediaUploadsPending: actual.usePropertyMediaUploadsPending,
  }
})

vi.mock('@/i18n/navigation', async () => ({
  ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
  useRouter: () => ({ push: state.push }),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { role: 'OWNER' } }) }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: state.notify }) }))
vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))

// Multi-step forms render slowly on a busy CI runner; the 1s default made findBy* flaky under load.
configure({ asyncUtilTimeout: 8000 })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(lookupPostalCode).mockResolvedValue(null)
  state.upload.mockReset()
  state.owners = []
  state.contacts = []
  state.query = { data: undefined, isError: false, isLoading: false, error: null, refetch: vi.fn() }
  state.create.mockResolvedValue({ id: 'new-property' })
  state.update.mockResolvedValue(editableProperty)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => vi.unstubAllGlobals())

describe('property forms', () => {
  it('shows and keeps the no-owner selection when the owner directory is empty', async () => {
    const user = setupUser()
    render(<CreatePropertyDashboardPage />)
    const owner = screen.getByRole('combobox', { name: /Conta com acesso ao imóvel/ })
    expect(owner).toHaveTextContent('Sem conta de acesso vinculada')
    expect(
      screen.getByText('Conta com acesso ao imóvel (opcional)', { selector: 'label' }),
    ).toHaveAttribute('data-shrink', 'true')
    await user.click(owner)
    await user.click(screen.getByRole('option', { name: 'Sem conta de acesso vinculada' }))
    expect(owner).toHaveTextContent('Sem conta de acesso vinculada')
  })

  it('clears an existing owner and saves the property without a linked account', async () => {
    const user = setupUser()
    state.owners = [{ id: 'owner-1', name: 'Dona Maria' }]
    state.query.data = { ...editableProperty, ownerUserId: 'owner-1' }
    render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    const owner = screen.getByRole('combobox', { name: /Conta com acesso ao imóvel/ })
    expect(owner).toHaveTextContent('Dona Maria')
    await user.click(owner)
    await user.click(screen.getByRole('option', { name: 'Sem conta de acesso vinculada' }))
    expect(owner).toHaveTextContent('Sem conta de acesso vinculada')
    await user.click(screen.getAllByRole('button', { name: /Publicação/ })[0])
    await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(state.update).toHaveBeenCalledOnce())
    expect(state.update).toHaveBeenCalledWith(expect.objectContaining({ ownerUserId: null }))
  })

  it('selects a CRM contact without changing the account that can access the property', async () => {
    const user = setupUser()
    state.contacts = [{ id: 'contact-1', name: 'Maria do CRM', email: 'maria@example.test' }]
    state.owners = [{ id: 'owner-1', name: 'Conta existente' }]
    state.query.data = { ...editableProperty, ownerUserId: 'owner-1' }
    render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    const contact = screen.getByRole('combobox', { name: 'Proprietário' })
    expect(contact).toHaveValue('')
    expect(screen.getByText(/Sem proprietário vinculado/)).toBeVisible()
    await user.click(contact)
    await user.click(screen.getByRole('option', { name: /Maria do CRM/ }))
    expect(contact).toHaveValue('Maria do CRM')
    expect(screen.getByRole('combobox', { name: /Conta com acesso/ })).toHaveTextContent(
      'Conta existente',
    )
    await user.click(screen.getAllByRole('button', { name: /Publicação/ })[0])
    await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(state.update).toHaveBeenCalledOnce())
    expect(state.update).toHaveBeenCalledWith(
      expect.objectContaining({ ownerContactId: 'contact-1', ownerUserId: 'owner-1' }),
    )
  })

  it('keeps an existing contact outside the options and can clear it without revoking access', async () => {
    const user = setupUser()
    state.owners = [{ id: 'owner-1', name: 'Conta existente' }]
    state.query.data = {
      ...editableProperty,
      ownerUserId: 'owner-1',
      ownerContactId: 'archived-contact',
      ownerContact: { id: 'archived-contact', name: 'Contato histórico' },
    }
    render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    const contact = screen.getByRole('combobox', { name: 'Proprietário' })
    expect(contact).toHaveValue('Contato histórico')
    await user.click(contact)
    await user.click(screen.getByRole('button', { name: 'Limpar seleção' }))
    expect(contact).toHaveValue('')
    await user.click(screen.getAllByRole('button', { name: /Publicação/ })[0])
    await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(state.update).toHaveBeenCalledOnce())
    expect(state.update).toHaveBeenCalledWith(
      expect.objectContaining({ ownerContactId: null, ownerUserId: 'owner-1' }),
    )
  })
})
