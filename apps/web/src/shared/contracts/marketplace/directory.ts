export const DIRECTORY_SORTS = ['recent', 'rating', 'reviews'] as const

export type DirectorySort = (typeof DIRECTORY_SORTS)[number]

export const DEFAULT_DIRECTORY_SORT: DirectorySort = 'recent'

export const DIRECTORY_MIN_RATING_OPTION = 4
