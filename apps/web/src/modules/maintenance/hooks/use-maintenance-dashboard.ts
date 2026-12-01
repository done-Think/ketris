'use client'

import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

import type {
  MaintenanceDashboardDialog,
  MaintenanceDashboardMenu,
} from '../types/maintenance-dashboard'
import { mapMaintenanceTicketToFormValues } from '../utils/maintenance-adapter'
import {
  useMaintenanceOptions,
  useMaintenanceTicket,
  useMaintenanceTickets,
} from './use-maintenance'
import { useMaintenanceDashboardView } from './use-maintenance-dashboard-view'
import { useMaintenanceFilters } from './use-maintenance-filters'
import { useMaintenanceTicketActions } from './use-maintenance-ticket-actions'

export function useMaintenanceDashboard() {
  const t = useTranslations('dashboard.maintenance')
  const { data: session } = useSession()
  const { filters, listFilters, setCurrentPage, ...filterActions } = useMaintenanceFilters()
  const [dialog, openDialog] = useState<MaintenanceDashboardDialog>(null)
  const [menu, setMenu] = useState<MaintenanceDashboardMenu | null>(null)
  const editingTicketId = dialog?.kind === 'edit' ? dialog.ticketId : null
  const deletingTicketId = dialog?.kind === 'delete' ? dialog.ticketId : null
  const ticketsQuery = useMaintenanceTickets(listFilters)
  const optionsQuery = useMaintenanceOptions()
  const editTicketQuery = useMaintenanceTicket(editingTicketId)
  const view = useMaintenanceDashboardView({
    tickets: ticketsQuery.data,
    options: optionsQuery.data,
  })
  const closeDialog = () => openDialog(null)
  const actions = useMaintenanceTicketActions({
    editingTicketId,
    deletingTicketId,
    onCreated: () => setCurrentPage(1),
    onDone: closeDialog,
  })
  const initialValues = useMemo(
    () =>
      editingTicketId && editTicketQuery.data
        ? mapMaintenanceTicketToFormValues(editTicketQuery.data)
        : undefined,
    [editingTicketId, editTicketQuery.data],
  )
  return {
    ...filters,
    ...filterActions,
    ...view,
    ...actions,
    t,
    session,
    currentPage: ticketsQuery.data?.pagination?.page ?? filters.currentPage,
    totalCount: ticketsQuery.data?.totalCount ?? 0,
    isLoading: ticketsQuery.isLoading,
    isError: ticketsQuery.isError,
    retry: ticketsQuery.refetch,
    editingTicketId,
    deletingTicketId,
    menuAnchor: menu?.anchor ?? null,
    menuTicketId: menu?.ticketId ?? null,
    isCreateDialogOpen: dialog?.kind === 'create' || dialog?.kind === 'edit',
    isFiltersDialogOpen: dialog?.kind === 'filters',
    linksOpen: dialog?.kind === 'links',
    providersOpen: dialog?.kind === 'providers',
    initialValues,
    isEditLoading: editTicketQuery.isLoading,
    isEditError: editTicketQuery.isError,
    retryEdit: editTicketQuery.refetch,
    setCurrentPage,
    openDialog,
    closeDialog,
    closeMenu: () => setMenu(null),
    openMenu: (anchor: HTMLElement, ticketId: string) => setMenu({ anchor, ticketId }),
  }
}
