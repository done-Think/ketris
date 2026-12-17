import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AgencyAutocomplete } from '../../components/AgencyAutocomplete'
import { registrationService } from '../../services/registration-service'

vi.mock('../../services/registration-service', () => ({
  registrationService: {
    searchAgencies: vi.fn(),
  },
}))

function renderAutocomplete(onChange = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <AgencyAutocomplete value={null} onChange={onChange} />
    </QueryClientProvider>,
  )

  return { onChange }
}

describe('AgencyAutocomplete', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('neither calls the API nor lists agencies before at least 2 characters are typed', async () => {
    const user = setupUser()
    renderAutocomplete()

    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByText('Digite ao menos 2 letras para buscar')).toBeInTheDocument()
    await user.type(screen.getByRole('combobox'), 'A')
    expect(screen.getByText('Digite ao menos 2 letras para buscar')).toBeInTheDocument()
    expect(registrationService.searchAgencies).not.toHaveBeenCalled()
  })

  it('searches (with debounce) and shows the options found', async () => {
    const user = setupUser()
    vi.mocked(registrationService.searchAgencies).mockResolvedValue([
      { id: 'agency-1', name: 'Imobiliária Alameda' },
    ])

    renderAutocomplete()

    await user.type(screen.getByLabelText(/Imobiliária/), 'Alameda')

    await waitFor(() => expect(registrationService.searchAgencies).toHaveBeenCalledWith('Alameda'))
    expect(await screen.findByText('Imobiliária Alameda')).toBeInTheDocument()
  })

  it('calls onChange with the chosen agency', async () => {
    const user = setupUser()
    vi.mocked(registrationService.searchAgencies).mockResolvedValue([
      { id: 'agency-1', name: 'Imobiliária Alameda' },
    ])
    const { onChange } = renderAutocomplete()

    await user.type(screen.getByLabelText(/Imobiliária/), 'Alameda')
    const option = await screen.findByText('Imobiliária Alameda')
    await user.click(option)

    expect(onChange).toHaveBeenCalledWith({ id: 'agency-1', name: 'Imobiliária Alameda' })
  })

  it('shows the no-options text', async () => {
    const user = setupUser()
    vi.mocked(registrationService.searchAgencies).mockResolvedValue([])

    renderAutocomplete()

    await user.type(screen.getByLabelText(/Imobiliária/), 'Inexistente')

    expect(await screen.findByText('Nenhuma imobiliária encontrada')).toBeInTheDocument()
  })
})
