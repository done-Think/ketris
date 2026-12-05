import { Skeleton } from '@mui/material'

import type { PanelSkeletonProps } from '@shared/types/panel-skeleton'

// Placeholder for a DataGrid or chart panel while its lazy chunk loads (next/dynamic).
export function PanelSkeleton({ height }: PanelSkeletonProps) {
  return <Skeleton variant="rounded" height={height} aria-busy="true" />
}
