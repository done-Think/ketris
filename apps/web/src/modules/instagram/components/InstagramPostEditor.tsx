'use client'

import {
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  Stack,
  SvgIcon,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { useTranslations } from 'next-intl'
import type { InstagramPhotoDrag, InstagramPostEditorProps } from '../types/instagram'
import { styles } from '../styles/instagram-post-editor.styles'
import { InstagramPhotoPreview } from './InstagramPhotoPreview'
import { InstagramPhotoCropper } from './InstagramPhotoCropper'
import {
  defaultInstagramCrop,
  getInstagramAspectRatio,
} from '@shared/contracts/instagram/photo-crop'
import type { InstagramImageSize } from '@shared/contracts/instagram/photo-crop.types'

function PhotoMoveIcon({ direction }: { direction: 'earlier' | 'later' }) {
  return (
    <SvgIcon sx={styles.arrowIcon}>
      <path
        transform={direction === 'later' ? 'rotate(180 12 12)' : undefined}
        d="M3.4 10.8 10 5.5c.8-.6 2-.1 2 1v2H20c.8 0 1.5.7 1.5 1.5v4c0 .8-.7 1.5-1.5 1.5h-8v2c0 1.1-1.2 1.6-2 1l-6.6-5.3a1.5 1.5 0 0 1 0-2.4Z"
      />
    </SvgIcon>
  )
}

export function InstagramPostEditor({
  images,
  selected,
  caption,
  onSelectionChange,
  onCaptionChange,
  disabled,
  crops,
  onCropsChange,
  onReadyChange,
}: InstagramPostEditorProps) {
  const t = useTranslations('properties.instagram')
  const gridRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<InstagramPhotoDrag | null>(null)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const announcementTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const moveFocus = useRef<HTMLElement | null>(null)
  const [drag, setDrag] = useState<InstagramPhotoDrag | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [editingUrl, setEditingUrl] = useState<string | null>(null)
  const lastEditingUrl = useRef<string | null>(null)
  const [imageSizes, setImageSizes] = useState<Record<string, InstagramImageSize>>({})
  const instructionsId = useId()
  const ordered = [...selected, ...images.filter((url) => !selected.includes(url))]
  const firstSize = imageSizes[selected[0]]
  const aspectRatio = firstSize
    ? getInstagramAspectRatio(firstSize)
    : (crops.find((crop) => crop.url === selected[0])?.aspectRatio ?? 1)
  const ready =
    Boolean(firstSize) &&
    editingUrl === null &&
    selected.every((url) => crops.find((crop) => crop.url === url)?.aspectRatio === aspectRatio)

  useEffect(() => {
    onReadyChange?.(ready)
  }, [onReadyChange, ready, selected])

  function rememberSize(url: string, size: InstagramImageSize) {
    setImageSizes((previous) =>
      previous[url]?.width === size.width && previous[url]?.height === size.height
        ? previous
        : { ...previous, [url]: size },
    )
  }

  function forgetSize(url: string) {
    setImageSizes((previous) => {
      if (!previous[url]) return previous
      const next = { ...previous }
      delete next[url]
      return next
    })
  }

  useEffect(() => {
    if (
      disabled ||
      !firstSize ||
      selected.every((url) => crops.find((crop) => crop.url === url)?.aspectRatio === aspectRatio)
    )
      return
    onCropsChange([
      ...crops.filter((crop) => !selected.includes(crop.url)),
      ...selected.map((url) => ({
        ...defaultInstagramCrop,
        ...crops.find((crop) => crop.url === url),
        url,
        aspectRatio,
      })),
    ])
  }, [aspectRatio, crops, disabled, firstSize, onCropsChange, selected])

  useLayoutEffect(() => {
    const target = moveFocus.current
    moveFocus.current = null
    if (!target?.isConnected) return
    const focusTarget =
      target instanceof HTMLButtonElement && target.disabled
        ? target
            .closest('[data-photo-actions]')
            ?.querySelector<HTMLElement>('button:not(:disabled)')
        : target
    focusTarget?.focus({ preventScroll: true })
  }, [selected])

  useEffect(() => {
    if (!editingUrl && lastEditingUrl.current) {
      const card = Array.from(gridRef.current?.children ?? []).find(
        (node) => node.getAttribute('data-photo-url') === lastEditingUrl.current,
      )
      card?.querySelector<HTMLButtonElement>('[data-crop-edit]')?.focus()
    }
    lastEditingUrl.current = editingUrl
  }, [editingUrl])

  useEffect(() => {
    const grid = gridRef.current
    const preventDragScroll = (event: TouchEvent) => {
      if (dragRef.current?.active && event.cancelable) event.preventDefault()
    }
    grid?.addEventListener('touchmove', preventDragScroll, { passive: false })
    return () => {
      grid?.removeEventListener('touchmove', preventDragScroll)
      if (holdTimer.current) clearTimeout(holdTimer.current)
      if (announcementTimer.current) clearTimeout(announcementTimer.current)
      dragRef.current = null
    }
  }, [])

  function move(url: string, targetIndex: number) {
    const index = selected.indexOf(url)
    if (
      disabled ||
      editingUrl !== null ||
      index < 0 ||
      targetIndex < 0 ||
      targetIndex >= selected.length ||
      index === targetIndex
    )
      return
    const next = [...selected]
    next.splice(index, 1)
    next.splice(targetIndex, 0, url)
    const focused = document.activeElement
    if (
      focused instanceof HTMLElement &&
      gridRef.current?.contains(focused) &&
      focused.closest<HTMLElement>('[data-photo-url]')?.dataset.photoUrl === url
    ) {
      moveFocus.current = focused
    }
    onSelectionChange(next)
    if (announcementTimer.current) clearTimeout(announcementTimer.current)
    setAnnouncement('')
    const message = t('photoMoved', { from: index + 1, to: targetIndex + 1 })
    announcementTimer.current = setTimeout(() => {
      announcementTimer.current = null
      setAnnouncement(message)
    }, 100)
  }

  function cancelDrag() {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    holdTimer.current = null
    dragRef.current = null
    setDrag(null)
  }

  function startDrag(event: PointerEvent<HTMLElement>, url: string, touchPending = false) {
    if (
      disabled ||
      editingUrl !== null ||
      event.button !== 0 ||
      dragRef.current ||
      selected.length < 2 ||
      !selected.includes(url)
    )
      return
    const next = {
      url,
      targetUrl: url,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      touchPending,
    }
    dragRef.current = next
    setDrag(next)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (event.currentTarget.tagName === 'IMG') {
      event.currentTarget
        .closest('[data-photo-url]')
        ?.querySelector<HTMLElement>('[data-photo-actions]')
        ?.focus({ preventScroll: true })
    }
    if (touchPending) {
      holdTimer.current = setTimeout(() => {
        holdTimer.current = null
        if (dragRef.current !== next) return
        const active = { ...next, active: true }
        dragRef.current = active
        setDrag(active)
      }, 300)
    }
  }

  function updateDrag(event: PointerEvent<HTMLElement>) {
    const current = dragRef.current
    if (disabled || !current || current.pointerId !== event.pointerId) return
    const distance = Math.hypot(event.clientX - current.startX, event.clientY - current.startY)
    if (current.touchPending && !current.active) {
      if (distance >= 6) cancelDrag()
      return
    }
    const active = current.active || distance >= 6
    if (!active) return
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-photo-url]')
    const targetUrl = target?.dataset.photoUrl
    const next = {
      ...current,
      active,
      targetUrl:
        target && gridRef.current?.contains(target) && targetUrl && selected.includes(targetUrl)
          ? targetUrl
          : current.url,
    }
    dragRef.current = next
    setDrag(next)
  }

  function finishDrag(event: PointerEvent<HTMLElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    updateDrag(event)
    const current = dragRef.current
    cancelDrag()
    if (current?.active) move(current.url, selected.indexOf(current.targetUrl))
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2">{t('reviewInstructions', { count: selected.length })}</Typography>
      <Typography id={instructionsId} variant="caption" color="text.secondary">
        {t('reorderInstructions')}
      </Typography>
      <Box
        ref={gridRef}
        role="list"
        aria-label={t('photoList')}
        aria-describedby={instructionsId}
        sx={styles.grid}
      >
        {ordered.map((url) => {
          const index = selected.indexOf(url)
          return (
            <Box
              key={url}
              role="listitem"
              data-photo-url={url}
              sx={[
                styles.card,
                index >= 0 ? styles.selected : {},
                !disabled && drag?.active && drag.url === url ? styles.dragging : {},
                !disabled && drag?.active && drag.targetUrl === url && drag.url !== url
                  ? styles.dropTarget
                  : {},
              ]}
            >
              {index === 0 && (
                <Chip label={t('cover')} size="small" color="primary" sx={styles.coverBadge} />
              )}
              {editingUrl === url && !disabled ? (
                <InstagramPhotoCropper
                  key={url}
                  url={url}
                  crop={{
                    ...defaultInstagramCrop,
                    ...crops.find((crop) => crop.url === url),
                    aspectRatio,
                  }}
                  onSize={(size) => rememberSize(url, size)}
                  onClose={() => setEditingUrl(null)}
                  onSave={(crop) => {
                    onCropsChange([...crops.filter((item) => item.url !== url), { url, ...crop }])
                    setEditingUrl(null)
                  }}
                />
              ) : (
                <InstagramPhotoPreview
                  url={url}
                  reorderable={!disabled && !editingUrl && index >= 0 && selected.length > 1}
                  crop={{
                    ...defaultInstagramCrop,
                    ...crops.find((crop) => crop.url === url),
                    aspectRatio,
                  }}
                  onSize={(size) => rememberSize(url, size)}
                  imageProps={{
                    alt: t('photo'),
                    onError: () => forgetSize(url),
                    onPointerDown: (event) => startDrag(event, url, event.pointerType === 'touch'),
                    onPointerMove: updateDrag,
                    onPointerUp: finishDrag,
                    onPointerCancel: cancelDrag,
                    onLostPointerCapture: cancelDrag,
                    onContextMenu: (event) => {
                      if (!disabled && index >= 0 && selected.length > 1) event.preventDefault()
                    },
                  }}
                />
              )}
              <Box sx={styles.controls}>
                <FormControlLabel
                  sx={styles.selection}
                  label={index >= 0 ? t('photoOrder', { order: index + 1 }) : t('selectPhoto')}
                  control={
                    <Checkbox
                      size="small"
                      checked={index >= 0}
                      disabled={disabled || (index < 0 && selected.length >= 20)}
                      onChange={(_, checked) =>
                        onSelectionChange(
                          checked ? [...selected, url] : selected.filter((item) => item !== url),
                        )
                      }
                    />
                  }
                />
                {index >= 0 && (
                  <Box
                    role="group"
                    tabIndex={-1}
                    data-photo-actions
                    aria-label={t('photoActions', { order: index + 1, count: selected.length })}
                    sx={styles.actions}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') cancelDrag()
                    }}
                  >
                    <Tooltip title={t('moveEarlier')}>
                      <Box component="span" sx={styles.actionWrapper}>
                        <IconButton
                          size="small"
                          sx={styles.arrowButton}
                          aria-label={t('moveEarlier')}
                          disabled={disabled || editingUrl !== null || index === 0}
                          onClick={() => move(url, index - 1)}
                        >
                          <PhotoMoveIcon direction="earlier" />
                        </IconButton>
                      </Box>
                    </Tooltip>
                    <Tooltip title={t('moveLater')}>
                      <Box component="span" sx={styles.actionWrapper}>
                        <IconButton
                          size="small"
                          sx={styles.arrowButton}
                          aria-label={t('moveLater')}
                          disabled={
                            disabled || editingUrl !== null || index === selected.length - 1
                          }
                          onClick={() => move(url, index + 1)}
                        >
                          <PhotoMoveIcon direction="later" />
                        </IconButton>
                      </Box>
                    </Tooltip>
                  </Box>
                )}
              </Box>
              {editingUrl !== url && (
                <Button
                  data-crop-edit
                  size="small"
                  disabled={disabled || editingUrl !== null}
                  onClick={() => {
                    cancelDrag()
                    setEditingUrl(url)
                  }}
                >
                  {t('adjustCrop')}
                </Button>
              )}
            </Box>
          )
        })}
      </Box>
      <Typography variant="caption" color="text.secondary">
        {t('imagePreparation')}
      </Typography>
      <Box role="status" aria-live="polite" aria-atomic="true" sx={styles.liveRegion}>
        {announcement}
      </Box>
      <TextField
        label={t('caption')}
        multiline
        minRows={4}
        value={caption}
        disabled={disabled}
        onChange={(event) => onCaptionChange(event.target.value)}
        inputProps={{ maxLength: 2200 }}
        helperText={`${caption.length}/2200`}
      />
    </Stack>
  )
}
