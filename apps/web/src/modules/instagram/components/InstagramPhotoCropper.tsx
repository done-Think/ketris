'use client'

import { useCallback, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { adjustInstagramCrop, defaultInstagramCrop } from '@shared/contracts/instagram/photo-crop'
import type {
  InstagramCrop,
  InstagramCropCorner,
  InstagramImageSize,
} from '@shared/contracts/instagram/photo-crop.types'
import type { InstagramCropDrag, InstagramPhotoCropperProps } from '../types/instagram'
import { styles } from '../styles/instagram-photo-crop.styles'

const corners: InstagramCropCorner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']

export function InstagramPhotoCropper({
  url,
  crop,
  onSave,
  onClose,
  onSize,
}: InstagramPhotoCropperProps) {
  const t = useTranslations('properties.instagram')
  const instructionsId = useId()
  const [draft, setDraft] = useState<InstagramCrop>(() => crop ?? { ...defaultInstagramCrop })
  const currentCrop = { ...draft, aspectRatio: crop?.aspectRatio }
  const [size, setSize] = useState<InstagramImageSize | null>(null)
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<InstagramCropDrag | null>(null)
  const focusSelection = useCallback((node: HTMLButtonElement | null) => node?.focus(), [])

  function start(event: PointerEvent<HTMLElement>, corner?: InstagramCropCorner) {
    const frameWidth = frame.current?.getBoundingClientRect().width
    if (!size || failed || event.button !== 0 || drag.current || !frameWidth) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      corner,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      frameWidth,
      crop: currentCrop,
    }
  }

  function move(event: PointerEvent<HTMLElement>) {
    const active = drag.current
    if (!active || !size || active.pointerId !== event.pointerId) return
    setDraft(
      adjustInstagramCrop(
        size,
        active.crop,
        ((event.clientX - active.startX) / active.frameWidth) * size.width,
        ((event.clientY - active.startY) / active.frameWidth) * size.width,
        active.corner,
      ),
    )
  }

  function keyboard(event: KeyboardEvent<HTMLElement>, corner?: InstagramCropCorner) {
    if (!size || failed || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
      return
    event.preventDefault()
    event.stopPropagation()
    const step =
      Math.max(1, Math.round(Math.min(size.width, size.height) / 100)) * (event.shiftKey ? 10 : 1)
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    setDraft(adjustInstagramCrop(size, currentCrop, dx, dy, corner))
  }

  return (
    <Stack
      role="group"
      aria-label={t('adjustCrop')}
      spacing={1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <Box
        ref={frame}
        sx={styles.editorFrame(size)}
        onPointerMove={move}
        onPointerUp={(event) => {
          move(event)
          drag.current = null
        }}
        onPointerCancel={() => {
          if (drag.current) setDraft(drag.current.crop)
          drag.current = null
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <Box
          component="img"
          src={url}
          alt={t('cropPreview')}
          draggable={false}
          sx={styles.originalImage}
          onLoad={(event) => {
            const { naturalWidth: width, naturalHeight: height } = event.currentTarget
            if (width && height) {
              setSize({ width, height })
              onSize?.({ width, height })
            }
          }}
          onError={() => setFailed(true)}
        />
        {size && !failed && (
          <Box sx={styles.cropSelection(size, currentCrop)}>
            <Box
              component="button"
              type="button"
              ref={focusSelection}
              aria-label={t('cropSelection')}
              aria-describedby={instructionsId}
              sx={styles.moveSelection}
              onPointerDown={(event) => start(event)}
              onKeyDown={(event) => keyboard(event)}
            />
            {corners.map((corner) => (
              <Box
                component="button"
                type="button"
                key={corner}
                aria-label={t('cropCorner', { corner: t(corner) })}
                aria-describedby={instructionsId}
                sx={styles.corner(corner)}
                onPointerDown={(event) => start(event, corner)}
                onKeyDown={(event) => keyboard(event, corner)}
              />
            ))}
          </Box>
        )}
      </Box>
      <Typography id={instructionsId} variant="caption" color="text.secondary">
        {t('cropInstructions')}
      </Typography>
      {failed && <Alert severity="error">{t('cropLoadError')}</Alert>}
      <Stack direction="row" useFlexGap sx={styles.actions}>
        <Button
          size="small"
          disabled={!size || failed}
          onClick={() => setDraft({ ...defaultInstagramCrop })}
        >
          {t('cropReset')}
        </Button>
        <Button size="small" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button
          size="small"
          variant="contained"
          disabled={!size || failed}
          onClick={() => onSave(currentCrop)}
        >
          {t('cropApply')}
        </Button>
      </Stack>
    </Stack>
  )
}
