'use client'

import { useRef } from 'react'
import { Box, Button, Chip, IconButton, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import type { InspectionItem } from '../../../types/inspection'
import { conditionColor } from './inspection-conditions'

interface InspectionItemRowProps {
  item: InspectionItem
  editable: boolean
  busy: boolean
  onRemove: () => void
  onAddPhoto: (file: File) => void
  onRemovePhoto: (photoId: string) => void
}

export function InspectionItemRow({
  item,
  editable,
  busy,
  onRemove,
  onAddPhoto,
  onRemovePhoto,
}: InspectionItemRowProps) {
  const t = useTranslations('contracts.inspections')
  const conditions = useTranslations('contracts.inspections.conditions')
  const picker = useRef<HTMLInputElement>(null)

  return (
    <Stack spacing={1} data-cy="inspection-item">
      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
        <Typography variant="body2" fontWeight={600}>
          {item.name}
        </Typography>
        <Chip
          size="small"
          color={conditionColor(item.condition)}
          label={conditions(item.condition)}
        />
      </Stack>
      {item.notes && <Typography variant="body2">{item.notes}</Typography>}
      {item.photos.length > 0 && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {item.photos.map((photo) => (
            <Box key={photo.id} position="relative">
              {photo.url ? (
                <a href={photo.url} target="_blank" rel="noreferrer">
                  {/* Temporary signed URL: next/image would not be able to optimize it. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={t('photoAlt', { item: item.name })}
                    width={72}
                    height={72}
                    style={{ objectFit: 'cover', borderRadius: 6 }}
                  />
                </a>
              ) : (
                <Typography variant="caption">{t('photoUnavailable')}</Typography>
              )}
              {editable && (
                <IconButton
                  size="small"
                  aria-label={t('removePhoto')}
                  disabled={busy}
                  onClick={() => onRemovePhoto(photo.id)}
                  style={{ position: 'absolute', top: -8, right: -8 }}
                >
                  ×
                </IconButton>
              )}
            </Box>
          ))}
        </Stack>
      )}
      {editable && (
        <Stack direction="row" spacing={1}>
          <input
            ref={picker}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            data-cy="inspection-photo-input"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onAddPhoto(file)
            }}
          />
          <Button size="small" disabled={busy} onClick={() => picker.current?.click()}>
            {t('addPhoto')}
          </Button>
          <Button size="small" color="error" disabled={busy} onClick={onRemove}>
            {t('removeItem')}
          </Button>
        </Stack>
      )}
    </Stack>
  )
}
