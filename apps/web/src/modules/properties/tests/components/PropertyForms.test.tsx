import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement, ReactNode } from 'react'
import {
  act,
  fireEvent,
  render as renderWithTestingLibrary,
  configure,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatePropertyDashboardPage } from '../../components/CreatePropertyDashboardPage'
import { EditPropertyDashboardPage } from '../../components/EditPropertyDashboardPage'
import { editableProperty } from '../fixtures/editable-property'
import { lookupPostalCode } from '../../services/postal-code-service'
import type { Property, PropertyMediaInput, PropertyOwnerOption } from '../../types/property'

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
function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })
  return renderWithTestingLibrary(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
}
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
  it('names the property type select with its visible title', () => {
    render(<CreatePropertyDashboardPage />)

    expect(screen.getByRole('combobox', { name: 'Tipo de imóvel' })).toBeVisible()
  })

  it('shows and keeps the no-owner selection when the owner directory is empty', async () => {
    const user = userEvent.setup({ delay: null })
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
    const user = userEvent.setup({ delay: null })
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
    const user = userEvent.setup({ delay: null })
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
    const user = userEvent.setup({ delay: null })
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

  it('validates the current step before allowing the user to advance', async () => {
    const user = userEvent.setup({ delay: null })
    render(<CreatePropertyDashboardPage />)
    expect(screen.getByLabelText('Título do anúncio')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    expect(await screen.findByText('Informe o título do anúncio')).toBeVisible()
    expect(state.create).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('CEP')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Título do anúncio'), 'Casa com jardim')
    await user.type(screen.getByLabelText('Descrição'), 'Casa ampla com jardim e garagem')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    expect(await screen.findByLabelText('Endereço', { selector: 'input' })).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    expect(await screen.findByText('Informe o endereço')).toBeVisible()
    expect(screen.queryByLabelText('Área útil')).not.toBeInTheDocument()
  })

  async function openAddressStepWithErrors(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Título do anúncio'), 'Casa com jardim')
    await user.type(screen.getByLabelText('Descrição'), 'Casa ampla com jardim e garagem')
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await screen.findByLabelText('Endereço', { selector: 'input' })
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    expect(await screen.findByText('Informe o CEP')).toBeVisible()
  }

  it('clears the required postal code error once a valid postal code is typed', async () => {
    vi.mocked(lookupPostalCode).mockResolvedValueOnce({
      street: 'Avenida Paulista',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    })
    const user = userEvent.setup({ delay: null })
    render(<CreatePropertyDashboardPage />)
    await openAddressStepWithErrors(user)

    await user.type(screen.getByLabelText('CEP', { selector: 'input' }), '01310100')
    await user.tab()

    await waitFor(() => expect(screen.queryByText('Informe o CEP')).not.toBeInTheDocument())
    expect(screen.getByLabelText('CEP', { selector: 'input' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(screen.getByLabelText('Endereço', { selector: 'input' })).toHaveValue('Avenida Paulista')
  }, 20000)

  it('shows postal code not found instead of the stale required error', async () => {
    vi.mocked(lookupPostalCode).mockResolvedValueOnce(null)
    const user = userEvent.setup({ delay: null })
    render(<CreatePropertyDashboardPage />)
    await openAddressStepWithErrors(user)

    await user.type(screen.getByLabelText('CEP', { selector: 'input' }), '01999000')
    await user.tab()

    expect(await screen.findByText(/^CEP não encontrado/)).toBeVisible()
    expect(screen.queryByText('Informe o CEP')).not.toBeInTheDocument()
  }, 20000)

  async function fillDraftUntilPublication(user: ReturnType<typeof userEvent.setup>) {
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
    const user = userEvent.setup({ delay: null })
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
    const user = userEvent.setup()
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
    const user = userEvent.setup()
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
    const user = userEvent.setup({ delay: null })
    render(<CreatePropertyDashboardPage />)
    const save = await fillDraftUntilPublication(user)
    await user.dblClick(save)
    await waitFor(() => expect(state.push).toHaveBeenCalled())
    expect(state.create).toHaveBeenCalledOnce()
  }, 20000)

  it('lets the user save again after a failed attempt', async () => {
    const user = userEvent.setup({ delay: null })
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

  it('blocks advancing and submitting until all selected media uploads finish', async () => {
    const user = userEvent.setup({ delay: null })
    let finishUpload!: (value: PropertyMediaInput) => void
    state.upload.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = resolve
        }),
    )
    const { container } = render(<CreatePropertyDashboardPage />)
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
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    await user.upload(input, new File(['image'], 'slow.png', { type: 'image/png' }))
    await waitFor(() => expect(state.upload).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Próximo' })).toBeDisabled())
    fireEvent.submit(container.querySelector('form')!)
    expect(screen.queryByLabelText('Valor do aluguel')).not.toBeInTheDocument()
    expect(state.create).not.toHaveBeenCalled()
    await act(async () =>
      finishUpload({ url: '/api/properties/media/properties/tenant-1/slow.png', type: 'photo' }),
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Próximo' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    await user.type(await screen.findByLabelText('Valor do aluguel'), '2500,50')
    await user.click(screen.getByRole('checkbox', { name: 'Exige caução' }))
    await user.click(screen.getByRole('button', { name: 'Próximo' }))
    const save = await screen.findByRole('button', { name: 'Salvar rascunho' })
    expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument()
    await user.click(save)
    await waitFor(() => expect(state.create).toHaveBeenCalledOnce())
    expect(state.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Casa com jardim',
        price: 2500.5,
        purpose: 'RENT',
        media: [
          { url: '/api/properties/media/properties/tenant-1/slow.png', type: 'photo', order: 0 },
        ],
      }),
    )
    expect(state.push).toHaveBeenCalledWith({
      pathname: '/dashboard/properties/[id]',
      params: { id: 'new-property' },
    })
  }, 20000)

  it('preserves local edits and untouched initial values when a background refetch arrives', async () => {
    const user = userEvent.setup({ delay: null })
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
  it('blocks editing submission and forward navigation while an upload continues after leaving the media step', async () => {
    const user = userEvent.setup({ delay: null })
    state.query.data = editableProperty
    let finishUpload!: (value: PropertyMediaInput) => void
    state.upload.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = resolve
        }),
    )
    const { container } = render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    await user.click(screen.getAllByRole('button', { name: /Mídia/ })[0])
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    await user.upload(input, new File(['image'], 'slow.png', { type: 'image/png' }))
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Publicação/ })[0]).toBeDisabled(),
    )
    await user.click(screen.getAllByRole('button', { name: /Dados básicos/i })[0])
    fireEvent.submit(container.querySelector('form')!)
    expect(state.update).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Próximo' })).toBeDisabled()
    await act(async () =>
      finishUpload({ url: '/api/properties/media/properties/tenant-1/slow.png', type: 'photo' }),
    )
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Publicação/ })[0]).toBeEnabled(),
    )
    await user.click(screen.getAllByRole('button', { name: /Publicação/ })[0])
    await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(state.update).toHaveBeenCalledOnce())
    expect(state.update.mock.calls[0][0].media).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: '/api/properties/media/properties/tenant-1/slow.png' }),
      ]),
    )
  })

  it('accepts only digits in the numeric fields and has no spin arrows', async () => {
    const user = userEvent.setup({ delay: null })
    state.query.data = editableProperty
    render(<EditPropertyDashboardPage propertyId={editableProperty.id} />)
    await user.click(screen.getAllByRole('button', { name: /Características/ })[0])
    const bedrooms = await screen.findByLabelText('Quartos')
    expect(bedrooms).toHaveAttribute('type', 'text')
    fireEvent.input(bedrooms, { target: { value: '1abc5' } })
    expect(bedrooms).toHaveValue('15')
    const area = screen.getByLabelText('Área útil')
    expect(area).toHaveAttribute('type', 'text')
    fireEvent.input(area, { target: { value: '85,5x' } })
    expect(area).toHaveValue('85.5')
  })
})
