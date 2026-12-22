import type { ReactNode, RefObject } from 'react'

import type { DirectorySort } from '@shared/contracts/marketplace/directory'

import type { DirectoryRatingFilters } from './review-rating'
import type { ViewMode } from './search'

export type DirectoryQuery = {
  q?: string
  page: number
  pageSize: number
  sort?: DirectorySort
  minRating?: number
}

export type DirectoryPage<TItem> = {
  items: TItem[]
  totalCount: number
  page: number
  pageSize: number
}

export type DirectoryListFilters = DirectoryRatingFilters & {
  q: string
  pageSize: number
}

export type UseDirectoryListParams<TApi, TItem> = {
  queryKey: (filters: DirectoryListFilters) => readonly unknown[]
  fetchPage: (query: DirectoryQuery) => Promise<DirectoryPage<TApi>>
  toItem: (item: TApi) => TItem
  pageSize: number
  ratingFilters: DirectoryRatingFilters
}

export type UseDirectoryListResult<TItem> = {
  items: TItem[]
  totalCount: number
  hasMoreItems: boolean
  isLoading: boolean
  isLoadingMore: boolean
  isError: boolean
  loadMoreRef: RefObject<HTMLDivElement>
  search: string
  setSearch: (value: string) => void
}

export type DirectoryPageHeaderProps = {
  actions?: ReactNode
  placeholder?: string
  resultCountLabel: string
  search?: string
  onSearchChange?: (value: string) => void
  title: string
}

export type DirectoryLoadMoreStatusProps = {
  emptyLabel: string
  hasItems: boolean
  hasMoreItems: boolean
  isLoadingMore: boolean
  loadedLabel: string
  loadingLabel: string
  loadMoreRef: RefObject<HTMLDivElement>
}

export type DirectoryViewModeToggleProps = {
  value: ViewMode
  onChange: (viewMode: ViewMode) => void
}
