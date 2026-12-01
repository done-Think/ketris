'use client'

import { useSession } from 'next-auth/react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

import type { MaintenanceFilter, MaintenanceMetric } from '../types/maintenance'
import type {
  MaintenanceDashboardDialog,
  MaintenanceDashboardMenu,
} from '../types/maintenance-dashboard'
import {
  mapMaintenanceStatusToApi,
  mapMaintenanceTicketListItemFromApi,
  mapMaintenanceTicketToFormValues,
} from '../utils/maintenance-adapter'
import {
  useMaintenanceOptions,
  useMaintenanceTicket,
  useMaintenanceTickets,
} from './use-maintenance'
import { useMaintenanceFilters } from './use-maintenance-filters'
import { useMaintenanceTicketActions } from './use-maintenance-ticket-actions'

export function useMaintenanceDashboard() {
  const t = useTranslations('dashboard.maintenance')
  const formatter = useFormatter()
  const { data: session } = useSession()
  const { filters, listFilters, setCurrentPage, ...filterActions } = useMaintenanceFilters()
  const [dialog, openDialog] = useState<MaintenanceDashboardDialog>(null)
  const [menu, setMenu] = useState<MaintenanceDashboardMenu | null>(null)
  const editingTicketId = dialog?.kind === 'edit' ? dialog.ticketId : null
  const deletingTicketId = dialog?.kind === 'delete' ? dialog.ticketId : null
  const ticketsQuery = useMaintenanceTickets(listFilters)
  const optionsQuery = useMaintenanceOptions()
  const editTicketQuery = useMaintenanceTicket(editingTicketId)
  const properties = [
    ...new Map(
      (optionsQuery.data?.contracts ?? []).map((contract) => [
        contract.propertyId,
        { id: contract.propertyId, title: contract.propertyTitle },
      ]),
    ).values(),
  ]
  const pagedTickets = (ticketsQuery.data?.items ?? []).map((item) =>
    mapMaintenanceTicketListItemFromApi(item, (value) =>
      formatter.dateTime(new Date(value), 'short'),
    ),
  )
  const summary = ticketsQuery.data?.summary
  const metrics: MaintenanceMetric[] = [
    { label: 'open', value: formatter.number(summary?.byStatus.OPEN ?? 0) },
    { label: 'urgent', value: formatter.number(summary?.urgentCount ?? 0) },
  ]
  if (summary?.averageResolutionDays !== null && summary?.averageResolutionDays !== undefined)
    metrics.push({
      label: 'averageResolution',
      value: t('metrics.averageResolutionUnit', {
        days: formatter.number(summary.averageResolutionDays, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      }),
    })
  const closeDialog = () => openDialog(null)
  const actions = useMaintenanceTicketActions({
    editingTicketId,
    deletingTicketId,
    onCreated: () => setCurrentPage(1),
    onDone: closeDialog,
  })
  function getFilterCount(value: MaintenanceFilter['value']) {
    if (value === 'all') return summary?.totalCount ?? 0
    if (value === 'urgent') return summary?.urgentCount ?? 0
    return summary?.byStatus[mapMaintenanceStatusToApi(value)] ?? 0
  }
  return {
    ...filters,
    ...filterActions,
    ...actions,
    t,
    session,
    properties,
    pagedTickets,
    metrics,
    getFilterCount,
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
    initialValues:
      editingTicketId && editTicketQuery.data
        ? mapMaintenanceTicketToFormValues(editTicketQuery.data)
        : undefined,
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
