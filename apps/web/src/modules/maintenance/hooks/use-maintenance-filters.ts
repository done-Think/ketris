'use client'

import { useDebouncedValue } from '@shared/hooks/use-debounced-value'
import { useListState } from '@shared/hooks/use-list-state'
import { useSearchParams } from 'next/navigation'
import { useLocale } from 'next-intl'
import { useMemo } from 'react'

import { useRouter } from '@/i18n/navigation'
import { resolveLocale } from '@/i18n/routing'
import type { MaintenanceFilter } from '../types/maintenance'
import type { MaintenanceDashboardFilters } from '../types/maintenance-dashboard'
import {
  mapMaintenancePriorityToApi,
  mapMaintenanceStatusToApi,
} from '../utils/maintenance-adapter'

const initialFilters: MaintenanceDashboardFilters = {
  activeFilter: 'all',
  search: '',
  propertyFilter: 'all',
  categoryFilter: 'all',
  currentPage: 1,
  rowsPerPage: 5,
  archived: false,
}

export function useMaintenanceFilters() {
  const locale = resolveLocale(useLocale())
  const router = useRouter()
  const contractFilter = useSearchParams()?.get('contractId') || null
  const { filters, setFilter } = useListState(initialFilters)
  const { activeFilter, propertyFilter, categoryFilter, currentPage, rowsPerPage, archived } =
    filters
  const search = useDebouncedValue(filters.search, 300)
  const listFilters = useMemo(
    () => ({
      archived,
      locale,
      status:
        activeFilter !== 'all' && activeFilter !== 'urgent'
          ? mapMaintenanceStatusToApi(activeFilter)
          : undefined,
      priority: activeFilter === 'urgent' ? mapMaintenancePriorityToApi('urgent') : undefined,
      propertyId: propertyFilter === 'all' ? undefined : propertyFilter,
      contractId: contractFilter ?? undefined,
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      search: search.trim() || undefined,
      page: currentPage,
      pageSize: rowsPerPage,
    }),
    [
      activeFilter,
      archived,
      categoryFilter,
      contractFilter,
      currentPage,
      locale,
      propertyFilter,
      rowsPerPage,
      search,
    ],
  )
  function changeFilter<Key extends keyof MaintenanceDashboardFilters>(
    key: Key,
    value: MaintenanceDashboardFilters[Key],
  ) {
    setFilter(key, value)
    setFilter('currentPage', 1)
  }
  return {
    filters,
    listFilters,
    contractFilter,
    clearContractFilter: () => {
      setFilter('currentPage', 1)
      router.replace('/dashboard/maintenance')
    },
    setCurrentPage: (page: number) => setFilter('currentPage', page),
    setRowsPerPage: (rows: number) => changeFilter('rowsPerPage', rows),
    setSearch: (value: string) => changeFilter('search', value),
    setArchived: (value: boolean) => changeFilter('archived', value),
    handleActiveFilterChange: (value: MaintenanceFilter['value']) =>
      changeFilter('activeFilter', value),
    handlePropertyFilterChange: (value: string) => changeFilter('propertyFilter', value),
    handleCategoryFilterChange: (value: MaintenanceDashboardFilters['categoryFilter']) =>
      changeFilter('categoryFilter', value),
  }
}
