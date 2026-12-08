'use client'

import dynamic from 'next/dynamic'
import { Box, Skeleton, useMediaQuery, useTheme } from '@mui/material'

import type { SearchResultsMapPanelProps } from '../../types/search'
import { styles } from '../../styles/search-results-map-panel.styles'

const SearchResultsMap = dynamic(
  () => import('../SearchResultsMap').then((module) => module.SearchResultsMap),
  {
    ssr: false,
    loading: () => <Skeleton variant="rounded" height="100%" aria-busy="true" />,
  },
)

export function SearchResultsMapPanel({
  properties,
  selectedPropertyId,
  setSelectedPropertyId,
  searchQuery,
  viewerLocation,
  locationUpdatedAt,
}: SearchResultsMapPanelProps) {
  const theme = useTheme()
  const showMap = useMediaQuery(theme.breakpoints.up('lg'))

  return (
    <Box sx={styles.box}>
      {showMap && (
        <SearchResultsMap
          locationUpdatedAt={locationUpdatedAt}
          viewerLocation={viewerLocation}
          properties={properties}
          selectedPropertyId={selectedPropertyId}
          onSelectProperty={setSelectedPropertyId}
          searchQuery={searchQuery}
        />
      )}
    </Box>
  )
}
