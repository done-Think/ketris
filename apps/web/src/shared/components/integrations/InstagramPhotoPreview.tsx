'use client'

import { Box } from '@mui/material'
import { useState } from 'react'
import type { InstagramImageSize, InstagramPhotoPreviewProps } from '@shared/types/instagram-crop'
import { styles } from '@shared/styles/instagram-photo-crop.styles'
import { combineSx } from '@shared/utils/combine-sx'

export function InstagramPhotoPreview({
  url,
  crop,
  imageProps,
  onSize,
  reorderable,
}: InstagramPhotoPreviewProps) {
  const [size, setSize] = useState<InstagramImageSize | null>(null)
  return (
    <Box sx={[styles.frame, { aspectRatio: crop?.aspectRatio ?? 1 }]}>
      <Box
        component="img"
        {...imageProps}
        src={url}
        draggable={false}
        sx={combineSx(
          styles.image,
          reorderable ? styles.reorderableImage : undefined,
          size ? styles.positionedImage(size, crop) : undefined,
        )}
        onLoad={(event) => {
          const { naturalWidth: width, naturalHeight: height } = event.currentTarget
          if (width && height) {
            const next = { width, height }
            setSize(next)
            onSize?.(next)
          }
          imageProps?.onLoad?.(event)
        }}
      />
    </Box>
  )
}
