import { ThemeProvider } from '@mui/material'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { PropertyRowActions } from '../../components/PropertyRowActions'
import {
  useDeleteProperty,
  usePublishProperty,
  useUnpublishProperty,
} from '../../hooks/use-properties'
import type { DashboardProperty } from '../../types/dashboard-property'
import type { RenderSubscriptionActivation } from '../../types/subscription'

const { enqueueSnackbar } = vi.hoisted(() => ({ enqueueSnackbar: vi.fn() }))

vi.mock('next-auth/react', () => ({
  useSession: vi.fn(),
}))

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))

vi.mock('../../hooks/use-properties', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../hooks/use-properties')>()

  return {
    ...original,
    usePublishProperty: vi.fn(),
    useUnpublishProperty: vi.fn(),
    useDeleteProperty: vi.fn(),
  }
})

const property: DashboardProperty = {
  id: 'property-1',
  responsibleUserId: 'user-1',
  apiStatus: 'DRAFT',
  description: null,
  listing: {
    amenities: [],
    negotiationTerms: null,
    publishAfterReview: false,
    allowWhatsappContact: false,
    featured: false,
  },
  title: 'Apartamento Jardins',
  address: 'Alameda Lorena, 1420',
  location: 'Jardins, São Paulo',
  type: 'Apartamento',
  purpose: 'Aluguel',
  price: 'R$ 6.500/mês',
  status: 'inReview',
  broker: '',
  updatedAt: 'Há 2 horas',
  imageUrl: '',
  heroImageUrl: '',
  media: [],
  summary: {
    bedrooms: '3',
    bathrooms: '2',
    parkingSpaces: '2',
    area: '95m²',
    condominium: 'R$ 1.200',
    propertyTax: 'R$ 380/mês',
  },
  pricing: {
    rent: 'R$ 6.500/mês',
    sale: 'Não anunciado',
    condominium: 'R$ 1.200',
    propertyTax: 'R$ 380/mês',
  },
  activityHistory: [],
}

function mockSession(role: 'OWNER' | 'AGENT' | 'RENTER' = 'AGENT', userId = 'user-1') {
  vi.mocked(useSession).mockReturnValue({
    data: { role, user: { id: userId } },
    status: 'authenticated',
    update: vi.fn(),
  } as unknown as ReturnType<typeof useSession>)
}

function mockMutations(
  overrides: {
    publish?: Record<string, unknown>
    unpublish?: Record<string, unknown>
    remove?: Record<string, unknown>
  } = {},
) {
  vi.mocked(usePublishProperty).mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
    ...overrides.publish,
  } as unknown as ReturnType<typeof usePublishProperty>)
  vi.mocked(useUnpublishProperty).mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
    ...overrides.unpublish,
  } as unknown as ReturnType<typeof useUnpublishProperty>)
  vi.mocked(useDeleteProperty).mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
    ...overrides.remove,
  } as unknown as ReturnType<typeof useDeleteProperty>)
}

function renderActions(
  overrides: Partial<DashboardProperty> = {},
  renderSubscriptionActivation?: RenderSubscriptionActivation,
) {
  const onView = vi.fn()

  render(
    <ThemeProvider theme={theme}>
      <PropertyRowActions
        property={{ ...property, ...overrides }}
        onView={onView}
        renderSubscriptionActivation={renderSubscriptionActivation}
      />
    </ThemeProvider>,
  )

  return { onView }
}

describe('PropertyRowActions', () => {
  it('restricts an additional agency broker while preserving editing access', async () => {
    mockSession('AGENT', 'additional-broker')
    renderActions({ apiStatus: 'PUBLISHED', agencyManaged: true, brokerIds: ['additional-broker'] })
    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toBeVisible()
    expect(screen.queryByRole('menuitem', { name: 'Despublicar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Inativar' })).not.toBeInTheDocument()
  })
  it('does not offer unpublishing or inactivation of an agency listing to its responsible broker', async () => {
    mockSession('AGENT', 'user-1')
    renderActions({ apiStatus: 'PUBLISHED', agencyManaged: true })
    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    expect(screen.queryByRole('menuitem', { name: 'Despublicar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Inativar' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toBeVisible()
  })
  it('does not offer Publicar for a rented property', async () => {
    mockSession('OWNER', 'owner-1')
    renderActions({ apiStatus: 'RENTED', status: 'rented' })
    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toBeVisible()
    expect(screen.queryByRole('menuitem', { name: 'Publicar' })).not.toBeInTheDocument()
  })
  it('never offers renter management actions even if responsible user IDs match', () => {
    mockSession('RENTER', property.responsibleUserId)
    mockMutations()
    renderActions()
    expect(screen.getByRole('button', { name: /Visualizar/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Mais ações/ })).not.toBeInTheDocument()
  })
  beforeEach(() => {
    vi.clearAllMocks()
    mockSession()
    mockMutations()
  })

  it('always shows the view button and calls onView when clicked', async () => {
    const { onView } = renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Visualizar/ }))
    expect(onView).toHaveBeenCalledOnce()
  })

  it('hides the more-actions menu for a property managed by another agency, even for the owner', () => {
    mockSession('OWNER', 'landlord')
    renderActions({ managedBy: 'Imobiliária Parceira' })

    expect(screen.getByRole('button', { name: /Visualizar/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Mais ações/ })).not.toBeInTheDocument()
  })

  it('hides the more-actions menu button when the actor cannot manage the property', () => {
    mockSession('AGENT', 'outro-usuario')
    renderActions()

    expect(screen.queryByRole('button', { name: /Mais ações/ })).not.toBeInTheDocument()
  })

  it('allows an additional broker to manage the property and hides actions after revocation', () => {
    mockSession('AGENT', 'additional-broker')
    const { unmount } = render(
      <PropertyRowActions
        property={{ ...property, brokerIds: ['additional-broker'] }}
        onView={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: /Mais ações/ })).toBeVisible()
    unmount()
    renderActions({ brokerIds: [] })
    expect(screen.queryByRole('button', { name: /Mais ações/ })).not.toBeInTheDocument()
  })

  it('shows Editar, Publicar and Inativar for a draft property when the actor can manage it', async () => {
    renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))

    expect(screen.getByRole('menuitem', { name: 'Editar' })).toBeVisible()
    expect(screen.getByRole('menuitem', { name: 'Publicar' })).toBeVisible()
    expect(screen.getByRole('menuitem', { name: 'Inativar' })).toBeVisible()
  })

  it('shows Despublicar instead of Publicar for a published property', async () => {
    renderActions({ apiStatus: 'PUBLISHED' })

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))

    expect(screen.getByRole('menuitem', { name: 'Despublicar' })).toBeVisible()
    expect(screen.queryByRole('menuitem', { name: 'Publicar' })).not.toBeInTheDocument()
  })

  it('closes the menu without error when Editar is clicked', async () => {
    renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Editar' }))

    await waitFor(() =>
      expect(screen.queryByRole('menuitem', { name: 'Editar' })).not.toBeInTheDocument(),
    )
  })

  it('publishes a draft property from the menu', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined)
    mockMutations({ publish: { mutateAsync } })
    renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Publicar' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith('property-1'))
  })

  it('explains the plan limit when republishing an inactive property', async () => {
    const mutateAsync = vi.fn().mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: { code: 'PLAN_LIMIT_REACHED' } } },
    })
    mockMutations({ publish: { mutateAsync } })
    renderActions({ apiStatus: 'INACTIVE' })

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Publicar' }))

    await waitFor(() =>
      expect(enqueueSnackbar).toHaveBeenCalledWith(
        'A conta atingiu o limite de imóveis do plano.',
        {
          variant: 'error',
        },
      ),
    )
  })

  it('offers the plans to the owner when publishing needs a subscription', async () => {
    mockSession('OWNER')
    mockMutations({
      publish: {
        mutateAsync: vi.fn().mockRejectedValue({
          isAxiosError: true,
          response: { status: 402, data: { error: { code: 'SUBSCRIPTION_REQUIRED' } } },
        }),
      },
    })
    renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Publicar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Assine para publicar' })
    expect(within(dialog).getByText(/O rascunho continua salvo/)).toBeVisible()
    expect(within(dialog).getByRole('link', { name: 'Ver planos' })).toHaveAttribute(
      'href',
      '/dashboard/plan?property=property-1',
    )
    expect(enqueueSnackbar).not.toHaveBeenCalled()
  })

  it('opens the subscription activation window when the owner publishes without a subscription', async () => {
    mockSession('OWNER')
    mockMutations({
      publish: {
        mutateAsync: vi.fn().mockRejectedValue({
          isAxiosError: true,
          response: { status: 402, data: { error: { code: 'SUBSCRIPTION_REQUIRED' } } },
        }),
      },
    })
    renderActions({}, ({ open, onClose }) =>
      open ? (
        <div role="dialog" aria-label="Ativar plano">
          <button onClick={onClose}>Fechar</button>
        </div>
      ) : null,
    )

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Publicar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Ativar plano' })
    expect(screen.queryByRole('dialog', { name: 'Assine para publicar' })).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog', { name: 'Ativar plano' })).not.toBeInTheDocument()
  })

  it('asks a broker to talk to the account owner when publishing needs a subscription', async () => {
    mockSession('AGENT')
    mockMutations({
      publish: {
        mutateAsync: vi.fn().mockRejectedValue({
          isAxiosError: true,
          response: { status: 402, data: { error: { code: 'SUBSCRIPTION_REQUIRED' } } },
        }),
      },
    })
    renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Publicar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Assine para publicar' })
    expect(within(dialog).getByText(/Peça ao responsável pela conta/)).toBeVisible()
    expect(within(dialog).queryByRole('link', { name: 'Ver planos' })).not.toBeInTheDocument()
  })

  it('unpublishes a published property from the menu', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined)
    mockMutations({ unpublish: { mutateAsync } })
    renderActions({ apiStatus: 'PUBLISHED' })

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Despublicar' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith('property-1'))
  })

  it('asks for confirmation and deletes the property from the menu', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined)
    mockMutations({ remove: { mutateAsync } })
    renderActions()

    await userEvent.click(screen.getByRole('button', { name: /Mais ações/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Inativar' }))

    const confirmDialog = (await screen.findByText('Inativar imóvel')).closest(
      '[role="dialog"]',
    ) as HTMLElement
    await userEvent.click(within(confirmDialog).getByRole('button', { name: 'Inativar' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith('property-1'))
  })
})
