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
  it('names the property type select with its visible title', () => {
    render(<CreatePropertyDashboardPage />)

    expect(screen.getByRole('combobox', { name: 'Tipo de imóvel' })).toBeVisible()
  })

  it('validates the current step before allowing the user to advance', async () => {
    const user = setupUser()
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

  async function openAddressStepWithErrors(user: ReturnType<typeof setupUser>) {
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
    const user = setupUser()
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
    const user = setupUser()
    render(<CreatePropertyDashboardPage />)
    await openAddressStepWithErrors(user)

    await user.type(screen.getByLabelText('CEP', { selector: 'input' }), '01999000')
    await user.tab()

    expect(await screen.findByText(/^CEP não encontrado/)).toBeVisible()
    expect(screen.queryByText('Informe o CEP')).not.toBeInTheDocument()
  }, 20000)

  it('accepts only digits in the numeric fields and has no spin arrows', async () => {
    const user = setupUser()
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
