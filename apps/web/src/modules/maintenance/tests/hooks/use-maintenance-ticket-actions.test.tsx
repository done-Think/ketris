import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  useCreateMaintenanceTicket,
  useDeleteMaintenanceTicket,
  useUpdateMaintenanceTicket,
} from '../../hooks/use-maintenance'
import { useMaintenanceTicketActions } from '../../hooks/use-maintenance-ticket-actions'
import type { MaintenanceCreateTicketFormValues } from '../../types/maintenance'
import type { MaintenanceTicketActionsOptions } from '../../types/maintenance-dashboard'
import { buildUpdateMaintenanceTicketPayload } from '../../utils/maintenance-adapter'

const mocks = vi.hoisted(() => ({
  enqueueSnackbar: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  deletePending: false,
}))

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.enqueueSnackbar }) }))
vi.mock('../../hooks/use-maintenance', () => ({
  useCreateMaintenanceTicket: vi.fn(),
  useUpdateMaintenanceTicket: vi.fn(),
  useDeleteMaintenanceTicket: vi.fn(),
}))

const values: MaintenanceCreateTicketFormValues = {
  contractId: 'contract-1',
  propertyId: 'property-1',
  category: 'PLUMBING',
  priority: 'high',
  title: 'Vazamento na cozinha',
  description: 'A pia está vazando desde ontem.',
}

function setup(overrides: Partial<MaintenanceTicketActionsOptions> = {}) {
  const options = {
    editingTicketId: null,
    deletingTicketId: null,
    onCreated: vi.fn(),
    onDone: vi.fn(),
    ...overrides,
  }
  const { result } = renderHook(() => useMaintenanceTicketActions(options))
  return { result, options }
}

describe('useMaintenanceTicketActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.deletePending = false
    vi.mocked(useCreateMaintenanceTicket).mockReturnValue({
      mutateAsync: mocks.create,
    } as unknown as ReturnType<typeof useCreateMaintenanceTicket>)
    vi.mocked(useUpdateMaintenanceTicket).mockReturnValue({
      mutateAsync: mocks.update,
    } as unknown as ReturnType<typeof useUpdateMaintenanceTicket>)
    vi.mocked(useDeleteMaintenanceTicket).mockImplementation(
      () =>
        ({
          mutateAsync: mocks.remove,
          isPending: mocks.deletePending,
        }) as unknown as ReturnType<typeof useDeleteMaintenanceTicket>,
    )
  })

  it('creates a ticket, confirms it, goes back to the first page and closes the dialog', async () => {
    mocks.create.mockResolvedValue({ id: 'ticket-1' })
    const { result, options } = setup()
    let created = false
    await act(async () => {
      created = await result.current.handleCreateTicket(values)
    })
    expect(created).toBe(true)
    expect(mocks.create).toHaveBeenCalledWith(values)
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Chamado criado com sucesso.', {
      variant: 'success',
    })
    expect(options.onCreated).toHaveBeenCalledOnce()
    expect(options.onDone).toHaveBeenCalledOnce()
  })

  it('keeps the dialog open and explains the failure when the ticket cannot be created', async () => {
    mocks.create.mockRejectedValue(new Error('offline'))
    const { result, options } = setup()
    let created = true
    await act(async () => {
      created = await result.current.handleCreateTicket(values)
    })
    expect(created).toBe(false)
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Não foi possível criar o chamado.', {
      variant: 'error',
    })
    expect(options.onCreated).not.toHaveBeenCalled()
    expect(options.onDone).not.toHaveBeenCalled()
  })

  it('saves only the ticket being edited, with the update payload', async () => {
    const withoutTicket = setup()
    await act(async () => {
      expect(await withoutTicket.result.current.handleSaveTicket(values)).toBe(false)
    })
    expect(mocks.update).not.toHaveBeenCalled()

    mocks.update.mockResolvedValue({ id: 'ticket-1' })
    const { result, options } = setup({ editingTicketId: 'ticket-1' })
    await act(async () => {
      expect(await result.current.handleSaveTicket(values)).toBe(true)
    })
    expect(mocks.update).toHaveBeenCalledWith({
      id: 'ticket-1',
      payload: buildUpdateMaintenanceTicketPayload(values),
    })
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Chamado atualizado com sucesso.', {
      variant: 'success',
    })
    expect(options.onDone).toHaveBeenCalledOnce()
  })

  it('deletes the selected ticket once and ignores a second click while it is pending', async () => {
    mocks.remove.mockResolvedValue(undefined)
    const { result, options } = setup({ deletingTicketId: 'ticket-1' })
    await act(async () => {
      await result.current.handleDeleteTicket()
    })
    expect(mocks.remove).toHaveBeenCalledWith('ticket-1')
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Chamado excluído com sucesso.', {
      variant: 'success',
    })
    expect(options.onDone).toHaveBeenCalledOnce()

    mocks.remove.mockClear()
    mocks.deletePending = true
    const pending = setup({ deletingTicketId: 'ticket-1' })
    expect(pending.result.current.isDeleting).toBe(true)
    await act(async () => {
      await pending.result.current.handleDeleteTicket()
    })
    expect(mocks.remove).not.toHaveBeenCalled()
  })
})
