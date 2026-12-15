import { act, fireEvent, configure, screen, waitFor } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatePropertyDashboardPage } from '../../components/CreatePropertyDashboardPage'
import { EditPropertyDashboardPage } from '../../components/EditPropertyDashboardPage'
import { editableProperty } from '../fixtures/editable-property'
import { renderPropertyForm as render } from '../fixtures/property-form-render'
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
  it('blocks advancing and submitting until all selected media uploads finish', async () => {
    const user = setupUser()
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

  it('blocks editing submission and forward navigation while an upload continues after leaving the media step', async () => {
    const user = setupUser()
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
})
