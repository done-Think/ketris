'use client'

import { queryDomainKeys } from '@shared/config/query-domains'
import { canConnectInstagram } from '@shared/lib/auth/instagram-access'

import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { useQueryClient } from '@tanstack/react-query'
import { useSnackbar } from 'notistack'
import { InstagramConnectionCard } from '@shared/components/integrations/InstagramConnectionCard'
import { InstagramPostEditor } from '@shared/components/integrations/InstagramPostEditor'
import { useInstagramConnection, useInstagramPublications } from '@shared/hooks/use-instagram'
import { instagramService } from '@shared/lib/api/instagram-service'
import { styles } from '../styles/property-instagram-panel.styles'
import type { PropertyInstagramPanelProps } from '../types/instagram'
import type { InstagramPhotoCrop } from '@shared/types/instagram-crop'

export function PropertyInstagramPanel({ property }: PropertyInstagramPanelProps) {
  const { data: session } = useSession()
  return canConnectInstagram(session?.role) ? (
    <PersonalPropertyInstagramPanel property={property} />
  ) : null
}

function PersonalPropertyInstagramPanel({ property }: PropertyInstagramPanelProps) {
  const t = useTranslations('properties.instagram')
  const connection = useInstagramConnection()
  const publications = useInstagramPublications(property.id, Boolean(connection.data?.configured))
  const client = useQueryClient()
  const { enqueueSnackbar } = useSnackbar()
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [caption, setCaption] = useState('')
  const [crops, setCrops] = useState<InstagramPhotoCrop[]>([])
  const [editorReady, setEditorReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const job = publications.data?.publications.find(
    (item) => item.accountId === connection.data?.accountId,
  )
  const images = [...new Set(property.media.map((image) => image.url))]
  const unavailable = job?.status === 'PUBLISHED' && job.errorCode === 'INSTAGRAM_MEDIA_UNAVAILABLE'
  const canReview = !job || ['FAILED', 'CANCELLED'].includes(job.status) || unavailable
  const canSubmit =
    connection.data?.connected &&
    !connection.data.expired &&
    property.apiStatus === 'PUBLISHED' &&
    canReview &&
    !publications.isPending &&
    !publications.isError
  async function submit() {
    if (!editorReady) return
    setBusy(true)
    try {
      await instagramService.queue(property.id, {
        caption,
        imageUrls: selected,
        imageCrops: crops.filter((crop) => selected.includes(crop.url)),
      })
      await client.invalidateQueries({ queryKey: queryDomainKeys.instagramPublications })
      enqueueSnackbar(t('queued'), { variant: 'info' })
      setOpen(false)
    } catch {
      enqueueSnackbar(t('postError'), { variant: 'error' })
    } finally {
      setBusy(false)
    }
  }
  async function retry() {
    if (!job) return
    setBusy(true)
    try {
      await instagramService.retry(job.id)
      await publications.refetch()
    } catch {
      enqueueSnackbar(t('postError'), { variant: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Box sx={styles.root}>
      <InstagramConnectionCard />
      <Stack spacing={1.5}>
        {job?.status === 'PUBLISHED' && (
          <Box>
            <Button
              disabled={busy || publications.isFetching}
              onClick={() => publications.refetch()}
            >
              {t('refreshStatus')}
            </Button>
            <Typography variant="caption" color="text.secondary" display="block">
              {t('checkInterval')}
            </Typography>
          </Box>
        )}
        {publications.isError && connection.data?.configured && (
          <Alert severity="error">{t('loadError')}</Alert>
        )}
        {publications.data?.publications.map((entry) => (
          <Alert
            key={entry.id}
            severity={
              entry.status === 'PUBLISHED' && entry.errorCode
                ? 'warning'
                : entry.status === 'PUBLISHED'
                  ? 'success'
                  : ['FAILED', 'BLOCKED'].includes(entry.status)
                    ? 'warning'
                    : 'info'
            }
          >
            <Typography variant="body2">
              {entry.status === 'PUBLISHED' && entry.errorCode
                ? t(
                    entry.errorCode === 'INSTAGRAM_MEDIA_UNAVAILABLE'
                      ? 'postUnavailable'
                      : entry.errorCode === 'INSTAGRAM_RECONNECT_REQUIRED'
                        ? 'checkReconnect'
                        : entry.errorCode === 'INSTAGRAM_CHECK_PENDING'
                          ? 'checkingPost'
                          : 'checkFailed',
                  )
                : t(`statuses.${entry.status}`)}
            </Typography>
            {entry.permalink && !(entry.status === 'PUBLISHED' && entry.errorCode) && (
              <Button
                component="a"
                href={entry.permalink}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('viewPost')}
              </Button>
            )}
            {entry.id === job?.id && entry.status === 'FAILED' && (
              <Button disabled={busy} onClick={retry}>
                {t('retry')}
              </Button>
            )}
          </Alert>
        ))}
        {canReview && (
          <Button
            variant="outlined"
            disabled={busy || !canSubmit}
            onClick={() => {
              setEditorReady(false)
              setSelected(images.slice(0, 20))
              setCaption(
                `${property.title}\n${property.location}\n${property.price}`.slice(0, 2200),
              )
              setOpen(true)
            }}
          >
            {t(unavailable ? 'repost' : 'reviewPost')}
          </Button>
        )}
      </Stack>
      <Dialog
        open={open}
        onClose={() => {
          if (!busy) setOpen(false)
        }}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>{t('target', { username: connection.data?.username ?? '' })}</DialogTitle>
        <DialogContent>
          {unavailable && <Alert severity="warning">{t('repostWarning')}</Alert>}
          <InstagramPostEditor
            crops={crops}
            onCropsChange={setCrops}
            images={images}
            selected={selected}
            caption={caption}
            onSelectionChange={(urls) => {
              setEditorReady(false)
              setSelected(urls)
            }}
            onCaptionChange={setCaption}
            onReadyChange={setEditorReady}
            disabled={busy}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setOpen(false)}>
            {t('cancel')}
          </Button>
          <Button
            variant="contained"
            disabled={busy || !editorReady || !selected.length || !canSubmit}
            onClick={submit}
          >
            {t('confirmPost')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
