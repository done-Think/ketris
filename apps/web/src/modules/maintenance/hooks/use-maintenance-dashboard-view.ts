'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { useCallback, useMemo } from 'react'

import type { MaintenanceFilter, MaintenanceMetric } from '../types/maintenance'
import type { MaintenanceDashboardViewSource } from '../types/maintenance-dashboard'
import {
  mapMaintenanceStatusToApi,
  mapMaintenanceTicketListItemFromApi,
} from '../utils/maintenance-adapter'

export function useMaintenanceDashboardView({ tickets, options }: MaintenanceDashboardViewSource) {
  const t = useTranslations('dashboard.maintenance')
  const formatter = useFormatter()
  const summary = tickets?.summary
  const properties = useMemo(
    () => [
      ...new Map(
        (options?.contracts ?? []).map((contract) => [
          contract.propertyId,
          { id: contract.propertyId, title: contract.propertyTitle },
        ]),
      ).values(),
    ],
    [options],
  )
  const pagedTickets = useMemo(
    () =>
      (tickets?.items ?? []).map((item) =>
        mapMaintenanceTicketListItemFromApi(item, (value) =>
          formatter.dateTime(new Date(value), 'short'),
        ),
      ),
    [tickets, formatter],
  )
  const metrics = useMemo(() => {
    const items: MaintenanceMetric[] = [
      { label: 'open', value: formatter.number(summary?.byStatus.OPEN ?? 0) },
      { label: 'urgent', value: formatter.number(summary?.urgentCount ?? 0) },
    ]
    if (summary?.averageResolutionDays !== null && summary?.averageResolutionDays !== undefined)
      items.push({
        label: 'averageResolution',
        value: t('metrics.averageResolutionUnit', {
          days: formatter.number(summary.averageResolutionDays, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
        }),
      })
    return items
  }, [summary, formatter, t])
  const getFilterCount = useCallback(
    (value: MaintenanceFilter['value']) => {
      if (value === 'all') return summary?.totalCount ?? 0
      if (value === 'urgent') return summary?.urgentCount ?? 0
      return summary?.byStatus[mapMaintenanceStatusToApi(value)] ?? 0
    },
    [summary],
  )
  return { properties, pagedTickets, metrics, getFilterCount }
}
