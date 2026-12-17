import { fireEvent, configure, screen, waitFor } from '@testing-library/react'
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
  async function fillDraftUntilPublication(user: ReturnType<typeof setupUser>) {
    await user.type(screen.getByLabelText('Título do anúncio'), 'Casa com jardim')
    await user.type(screen.getByLabelText('Descrição'), 'Casa ampla com jardim e garagem')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await screen.findByLabelText('Endereço', { selector: 'input' })
    for (const [label, value] of [
      ['Endereço', 'Rua das Flores'],
      ['Número', '10'],
      ['Bairro', 'Centro'],
      ['Cidade', 'Curitiba'],
      ['CEP', '80000000'],
    ]) {
      await user.type(screen.getByLabelText(label, { selector: 'input' }), value)
    }
    await user.click(screen.getByRole('combobox', { name: 'Estado' }))
    await user.click(screen.getByRole('option', { name: 'PR' }))
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    fireEvent.input(await screen.findByLabelText('Área útil'), { target: { value: '80' } })
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await waitFor(() => expect(screen.queryByLabelText('Área útil')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await user.type(await screen.findByLabelText('Valor do aluguel'), '2500,50')
    await user.click(screen.getByRole('checkbox', { name: 'Exige caução' }))
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    return screen.findByRole('button', { name: 'Salvar rascunho' })
  }

  it('saves a new property as a draft and does not promise publication', async () => {
    const user = setupUser()
    render(<CreatePropertyDashboardPage />)
    const save = await fillDraftUntilPublication(user)
    expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument()
    await user.click(save)
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce())
    expect(state.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Casa com jardim', price: 2500.5, purpose: 'RENT' }),
    )
    expect(state.publish).not.toHaveBeenCalled()
    expect(state.push).toHaveBeenCalledWith({
      pathname: '/dashboard/properties/[id]',
      params: { id: 'new-property' },
    })
  }, 20000)

  it('warns that the location is pending when the map service was unavailable', async () => {
    const user = setupUser()
    state.create.mockResolvedValue({
      ...editableProperty,
      id: 'new-property',
      address: { ...editableProperty.address!, latitude: null, longitude: null },
      locationPending: true,
    })
    render(<CreatePropertyDashboardPage />)
    await user.click(await fillDraftUntilPublication(user))
    await waitFor(() => expect(state.push).toHaveBeenCalled())
    expect(state.notify).toHaveBeenCalledWith(
      expect.stringContaining('o serviço de mapas está indisponível agora'),
      { variant: 'warning' },
    )
    expect(state.notify).not.toHaveBeenCalledWith(
      expect.stringContaining('Confira os dados do endereço'),
      expect.anything(),
    )
  }, 20000)

  it('asks to check the address when the edited address was not found', async () => {
    const user = setupUser()
    state.query.data = editableProperty
    state.update.mockResolvedValue({
      ...editableProperty,
      address: { ...editableProperty.address!, latitude: null, longitude: null },
      locationPending: false,
    })
    render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    await user.click(screen.getAllByRole('button', { name: /Publicação/ })[0])
    await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(state.push).toHaveBeenCalled())
    expect(state.notify).toHaveBeenCalledWith(
      expect.stringContaining('Confira os dados do endereço'),
      { variant: 'warning' },
    )
  })

  it('creates a single property when the draft button is double clicked', async () => {
    const user = setupUser()
    render(<CreatePropertyDashboardPage />)
    const save = await fillDraftUntilPublication(user)
    await user.dblClick(save)
    await waitFor(() => expect(state.push).toHaveBeenCalled())
    expect(state.create).toHaveBeenCalledOnce()
  }, 20000)

  it('lets the user save again after a failed attempt', async () => {
    const user = setupUser()
    state.create.mockRejectedValueOnce(new Error('network'))
    render(<CreatePropertyDashboardPage />)
    const save = await fillDraftUntilPublication(user)
    await user.click(save)
    await waitFor(() =>
      expect(state.notify).toHaveBeenCalledWith(expect.any(String), { variant: 'error' }),
    )
    await user.click(save)
    await waitFor(() => expect(state.create).toHaveBeenCalledTimes(2))
    expect(state.push).toHaveBeenCalledOnce()
  }, 20000)

  it('preserves local edits and untouched initial values when a background refetch arrives', async () => {
    const user = setupUser()
    state.query.data = editableProperty
    const { rerender } = render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    const title = screen.getByLabelText('Título do anúncio')
    await user.clear(title)
    await user.type(title, 'Minha edição local')
    state.query.data = {
      ...editableProperty,
      title: 'Título recebido no refetch',
      description: 'Descrição externa do imóvel',
    }
    rerender(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    expect(screen.getByLabelText('Título do anúncio')).toHaveValue('Minha edição local')
    expect(screen.getByLabelText('Descrição')).toHaveValue(editableProperty.description)

    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await screen.findByLabelText('Endereço', { selector: 'input' })
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await screen.findByLabelText('Área útil')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await waitFor(() => expect(screen.queryByLabelText('Área útil')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await screen.findByLabelText('Valor de referência do imóvel')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(state.update).toHaveBeenCalledOnce())
    expect(state.update).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Minha edição local',
        description: editableProperty.description,
        listing: editableProperty.listing,
        address: editableProperty.address,
      }),
    )
  })
})
