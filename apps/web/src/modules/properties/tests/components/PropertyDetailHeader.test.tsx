import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { PropertyDetailHeader } from '../../components/PropertyDetailHeader'
import type { DashboardProperty } from '../../types/dashboard-property'

vi.mock('next-auth/react', () => ({
  useSession: vi.fn(),
}))

vi.mocked(useSession).mockReturnValue({
  data: { user: { name: 'Ana' }, tenantId: 'tenant-1' },
  status: 'authenticated',
  update: vi.fn(),
} as unknown as ReturnType<typeof useSession>)

const baseProperty: DashboardProperty = {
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

function renderHeader(overrides: Partial<Parameters<typeof PropertyDetailHeader>[0]> = {}) {
  const onEdit = vi.fn()
  const onPublish = vi.fn()
  const onUnpublish = vi.fn()
  const onDeleteRequest = vi.fn()

  render(
    <ThemeProvider theme={theme}>
      <PropertyDetailHeader
        property={baseProperty}
        canManage
        isPublishing={false}
        isUnpublishing={false}
        isDeleting={false}
        onEdit={onEdit}
        onPublish={onPublish}
        onUnpublish={onUnpublish}
        onDeleteRequest={onDeleteRequest}
        {...overrides}
      />
    </ThemeProvider>,
  )

  return { onEdit, onPublish, onUnpublish, onDeleteRequest }
}

describe('PropertyDetailHeader', () => {
  it('keeps editing available while hiding publication removal actions for an agency broker', () => {
    renderHeader({
      property: { ...baseProperty, apiStatus: 'PUBLISHED' },
      canUnpublish: false,
      canInactivate: false,
    })
    expect(screen.queryByRole('button', { name: /Despublicar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Inativar/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Editar/ })).toBeVisible()
  })
  it('does not request administrative contracts in a read-only property detail', () => {
    renderHeader({
      property: {
        ...baseProperty,
        status: 'rented',
        apiStatus: 'RENTED',
        description: null,
        listing: {
          amenities: [],
          negotiationTerms: null,
          publishAfterReview: false,
          allowWhatsappContact: false,
          featured: false,
        },
        activeContractId: 'contract-1',
      },
      canManage: false,
    })
    expect(screen.queryByRole('button', { name: /^Contrato$/ })).not.toBeInTheDocument()
  })
  it('shows the active contract from the property for a manager', () => {
    renderHeader({
      property: {
        ...baseProperty,
        status: 'rented',
        apiStatus: 'RENTED',
        activeContractId: 'contract-1',
      },
    })
    expect(screen.getByRole('button', { name: /^Contrato$/ })).toBeVisible()
  })
  it('shows the manage actions and a Publicar button for a draft property when canManage is true', () => {
    renderHeader()

    expect(screen.getByRole('button', { name: /Editar/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Inativar/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Publicar/ })).toBeVisible()
  })

  it.each([
    ['rented', 'RENTED'],
    ['sold', 'SOLD'],
  ] as const)('does not offer Publicar for a %s property', (status, apiStatus) => {
    renderHeader({ property: { ...baseProperty, status, apiStatus } })

    expect(screen.getByRole('button', { name: /Editar/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Publicar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Despublicar/ })).not.toBeInTheDocument()
  })

  it('offers Publicar again for an inactive property', () => {
    renderHeader({ property: { ...baseProperty, status: 'inactive', apiStatus: 'INACTIVE' } })

    expect(screen.getByRole('button', { name: /Publicar/ })).toBeVisible()
  })

  it('shows a Despublicar button instead when the property is published', () => {
    renderHeader({ property: { ...baseProperty, apiStatus: 'PUBLISHED' } })

    expect(screen.getByRole('button', { name: /Despublicar/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Publicar/ })).not.toBeInTheDocument()
  })

  it('hides every manage action when canManage is false', () => {
    renderHeader({ canManage: false })

    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Inativar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Publicar/ })).not.toBeInTheDocument()
  })

  it('calls onEdit and onDeleteRequest when their buttons are clicked', async () => {
    const { onEdit, onDeleteRequest } = renderHeader()

    await userEvent.click(screen.getByRole('button', { name: /Editar/ }))
    await userEvent.click(screen.getByRole('button', { name: /Inativar/ }))

    expect(onEdit).toHaveBeenCalledOnce()
    expect(onDeleteRequest).toHaveBeenCalledOnce()
  })

  it('calls onPublish for a draft property and onUnpublish for a published one', async () => {
    const { onPublish } = renderHeader()
    await userEvent.click(screen.getByRole('button', { name: /Publicar/ }))
    expect(onPublish).toHaveBeenCalledOnce()

    const { onUnpublish } = renderHeader({ property: { ...baseProperty, apiStatus: 'PUBLISHED' } })
    await userEvent.click(screen.getByRole('button', { name: /Despublicar/ }))
    expect(onUnpublish).toHaveBeenCalledOnce()
  })

  it('disables the publish/unpublish button while a mutation is pending', () => {
    renderHeader({ isPublishing: true })

    expect(screen.getByRole('button', { name: /Publicar/ })).toBeDisabled()
  })
})
