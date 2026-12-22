import {
  maintenancePermissionsFixture,
  maintenanceTicketFixture,
} from '../fixtures/maintenance-ticket'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MaintenanceWorkflowControls } from '../../components/MaintenanceWorkflowControls'
import { useMaintenanceAction, useMaintenanceOptions } from '../../hooks/use-maintenance'
import { useMaintenanceProviderOptions } from '../../hooks/use-maintenance-providers'
import type { ApiMaintenanceTicket } from '../../types/service'

const { enqueueSnackbar } = vi.hoisted(() => ({ enqueueSnackbar: vi.fn() }))

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))

vi.mock('../../hooks/use-maintenance', () => ({
  useMaintenanceAction: vi.fn(),
  useMaintenanceOptions: vi.fn(),
}))

vi.mock('../../hooks/use-maintenance-providers', () => ({
  useMaintenanceProviderOptions: vi.fn(),
}))

const ticket: ApiMaintenanceTicket = maintenanceTicketFixture({
  id: 'MNT-0089',
  propertyId: 'p1',
  propertyTitle: 'Apt Jardins 3q',
  permissions: maintenancePermissionsFixture({ collaborate: true }),
  replacementRequests: [
    {
      id: 'r1',
      reason: 'Prestador não apareceu',
      status: 'PENDING',
      requestedById: 'user-1',
      requestedByName: 'Bruno Oliveira',
      decidedAt: null,
      decisionReason: null,
      decidedByName: null,
      createdAt: '2025-02-20T00:00:00.000Z',
    },
  ],
  category: 'PLUMBING',
  priority: 'URGENT',
  status: 'IN_PROGRESS',
  title: 'Vazamento na cozinha',
  description: 'Vazamento embaixo da pia da cozinha.',
  openedById: 'user-1',
  openedByName: 'Bruno Oliveira',
  resolvedAt: null,
  createdAt: '2025-02-20T00:00:00.000Z',
  updatedAt: '2025-02-20T00:00:00.000Z',
  activities: [],
  attachments: [],
})

const catalogEntry = {
  active: true,
  createdAt: '2025-02-20T00:00:00.000Z',
  updatedAt: '2025-02-20T00:00:00.000Z',
}

function mockSession(role: 'OWNER' | 'AGENT') {
  vi.mocked(useSession).mockReturnValue({
    data: { tenantId: 'tenant-1', user: { id: 'user-1' }, role },
    status: 'authenticated',
    update: vi.fn(),
  } as unknown as ReturnType<typeof useSession>)
}

describe('MaintenanceWorkflowControls', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useMaintenanceOptions).mockReturnValue({
      data: { contracts: [], users: [] },
    } as unknown as ReturnType<typeof useMaintenanceOptions>)
    vi.mocked(useMaintenanceAction).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useMaintenanceAction>)
    vi.mocked(useMaintenanceProviderOptions).mockReturnValue({
      data: {
        pages: [
          {
            items: [
              { ...catalogEntry, id: 'provider-1', name: 'Hidráulica Rápida' },
              { ...catalogEntry, id: 'provider-2', name: 'Elétrica Central' },
            ],
          },
        ],
      },
      isFetching: false,
      isError: false,
      hasNextPage: false,
    } as unknown as ReturnType<typeof useMaintenanceProviderOptions>)
  })

  it('lets an OWNER session role decide a pending replacement request', () => {
    mockSession('OWNER')
    render(<MaintenanceWorkflowControls ticket={ticket} />)

    expect(screen.getByRole('button', { name: 'Aprovar troca' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Rejeitar troca' })).toBeVisible()
  })

  it('leaves the replaced provider out of the catalog when approving a replacement', async () => {
    mockSession('OWNER')
    render(
      <MaintenanceWorkflowControls
        ticket={{ ...ticket, provider: { id: 'provider-1', name: 'Hidráulica Rápida' } }}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Aprovar troca' }))
    await userEvent.click(screen.getByRole('button', { name: 'Abrir opções' }))

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'ECElétrica Central',
    ])
  })

  it('explains when the API refuses approving the replacement with the current provider', async () => {
    mockSession('OWNER')
    vi.mocked(useMaintenanceAction).mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(
        new AxiosError('Conflict', '409', undefined, undefined, {
          status: 409,
          data: { error: { code: 'MAINTENANCE_REPLACEMENT_SAME_PROVIDER' } },
        } as AxiosResponse),
      ),
      isPending: false,
    } as unknown as ReturnType<typeof useMaintenanceAction>)
    render(
      <MaintenanceWorkflowControls
        ticket={{ ...ticket, provider: { id: 'provider-1', name: 'Hidráulica Rápida' } }}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Aprovar troca' }))
    await userEvent.click(screen.getByRole('button', { name: 'Abrir opções' }))
    await userEvent.click(screen.getByRole('option', { name: 'Elétrica Central' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Escolha um prestador diferente do atual para aprovar a troca.',
      { variant: 'error' },
    )
  })

  it('hides the replacement decision from other session roles', () => {
    mockSession('AGENT')
    render(<MaintenanceWorkflowControls ticket={ticket} />)

    expect(screen.getByText('Bruno Oliveira: Prestador não apareceu')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Aprovar troca' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rejeitar troca' })).not.toBeInTheDocument()
  })

  it('shows the provider phone with the Brazilian mask', () => {
    mockSession('AGENT')
    render(
      <MaintenanceWorkflowControls
        ticket={{
          ...ticket,
          provider: { id: 'provider-1', name: 'Hidráulica Rápida', phone: '11933335555' },
        }}
      />,
    )

    expect(screen.getByText('(11) 93333-5555')).toBeVisible()
  })
})
