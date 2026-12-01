'use client'

import { useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'

import type { MaintenanceCreateTicketFormValues } from '../types/maintenance'
import type { MaintenanceTicketActionsOptions } from '../types/maintenance-dashboard'
import { buildUpdateMaintenanceTicketPayload } from '../utils/maintenance-adapter'
import {
  useCreateMaintenanceTicket,
  useDeleteMaintenanceTicket,
  useUpdateMaintenanceTicket,
} from './use-maintenance'
import { useMaintenanceErrorMessage } from './use-maintenance-error-message'

export function useMaintenanceTicketActions({
  editingTicketId,
  deletingTicketId,
  onCreated,
  onDone,
}: MaintenanceTicketActionsOptions) {
  const t = useTranslations('dashboard.maintenance')
  const errorMessage = useMaintenanceErrorMessage()
  const { enqueueSnackbar } = useSnackbar()
  const createMutation = useCreateMaintenanceTicket()
  const updateMutation = useUpdateMaintenanceTicket()
  const deleteMutation = useDeleteMaintenanceTicket()
  async function handleCreateTicket(values: MaintenanceCreateTicketFormValues) {
    try {
      await createMutation.mutateAsync(values)
      enqueueSnackbar(t('notifications.createSuccess'), { variant: 'success' })
      onCreated()
      onDone()
      return true
    } catch (error) {
      enqueueSnackbar(errorMessage(error, t('notifications.createError')), { variant: 'error' })
      return false
    }
  }
  async function handleSaveTicket(values: MaintenanceCreateTicketFormValues) {
    if (!editingTicketId) return false
    try {
      await updateMutation.mutateAsync({
        id: editingTicketId,
        payload: buildUpdateMaintenanceTicketPayload(values),
      })
      enqueueSnackbar(t('notifications.updateSuccess'), { variant: 'success' })
      onDone()
      return true
    } catch (error) {
      enqueueSnackbar(errorMessage(error, t('notifications.updateError')), { variant: 'error' })
      return false
    }
  }
  async function handleDeleteTicket() {
    if (!deletingTicketId || deleteMutation.isPending) return
    try {
      await deleteMutation.mutateAsync(deletingTicketId)
      enqueueSnackbar(t('notifications.deleteSuccess'), { variant: 'success' })
      onDone()
    } catch (error) {
      enqueueSnackbar(errorMessage(error, t('notifications.deleteError')), { variant: 'error' })
    }
  }
  return {
    handleCreateTicket,
    handleSaveTicket,
    handleDeleteTicket,
    isDeleting: deleteMutation.isPending,
  }
}
