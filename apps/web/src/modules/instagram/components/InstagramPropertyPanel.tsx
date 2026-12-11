'use client'

import { useRef, useState } from 'react'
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
import { useSnackbar } from 'notistack'
import type { InstagramPhotoCrop } from '@shared/contracts/instagram/photo-crop.types'
import {
  useInstagramConnection,
  useInstagramPublications,
  useQueueInstagramPublication,
  useRetryInstagramPublication,
} from '../hooks/use-instagram'
import { styles } from '../styles/instagram-property-panel.styles'
import type { InstagramPropertyPanelProps, InstagramPublicationStatus } from '../types/instagram'
import { canConnectInstagram } from '../utils/instagram-access'
import { InstagramConnectionCard } from './InstagramConnectionCard'
import { InstagramPostEditor } from './InstagramPostEditor'

const endedStatuses: readonly InstagramPublicationStatus[] = ['FAILED', 'CANCELLED']

export function InstagramPropertyPanel(props: InstagramPropertyPanelProps) {
  const { data: session } = useSession()
  return canConnectInstagram(session?.role) ? <PersonalInstagramPropertyPanel {...props} /> : null
}

function PersonalInstagramPropertyPanel({
  propertyId,
  published,
  images,
  caption: defaultCaption,
}: InstagramPropertyPanelProps) {
  const t = useTranslations('properties.instagram')
  const connection = useInstagramConnection()
  const publications = useInstagramPublications(propertyId, Boolean(connection.data?.configured))
  const queue = useQueueInstagramPublication()
  const retryPublication = useRetryInstagramPublication()
  const { enqueueSnackbar } = useSnackbar()
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [caption, setCaption] = useState('')
  const [crops, setCrops] = useState<InstagramPhotoCrop[]>([])
  const [editorReady, setEditorReady] = useState(false)
  const pending = useRef(false)
  const reviewRequestId = useRef('')
  const retryRequest = useRef({ key: '', requestId: '' })
  const busy = queue.isPending || retryPublication.isPending
  const job = publications.data?.publications.find(
    (item) => item.accountId === connection.data?.accountId,
  )
  const unavailable = job?.status === 'PUBLISHED' && job.errorCode === 'INSTAGRAM_MEDIA_UNAVAILABLE'
  const canReview = !job || ['FAILED', 'CANCELLED'].includes(job.status) || unavailable
  const canSubmit =
    connection.data?.connected &&
    !connection.data.expired &&
    published &&
    canReview &&
    !publications.isPending &&
    !publications.isError
  async function runOnce(action: () => Promise<unknown>) {
    if (pending.current) return
    pending.current = true
    try {
      await action()
    } finally {
      pending.current = false
    }
  }
  function submit() {
    if (!editorReady) return
    void runOnce(async () => {
      try {
        const { publication } = await queue.mutateAsync({
          propertyId,
          input: {
            caption,
            imageUrls: selected,
            imageCrops: crops.filter((crop) => selected.includes(crop.url)),
            requestId: reviewRequestId.current,
          },
        })
        if (endedStatuses.includes(publication.status)) {
          reviewRequestId.current = crypto.randomUUID()
          enqueueSnackbar(t('previousAttemptFailed'), { variant: 'warning' })
          return
        }
        enqueueSnackbar(t('queued'), { variant: 'info' })
        setOpen(false)
      } catch {
        enqueueSnackbar(t('postError'), { variant: 'error' })
      }
    })
  }
  function retry() {
    if (!job) return
    const id = job.id
    const key = `${job.id}:${job.createdAt}`
    if (retryRequest.current.key !== key)
      retryRequest.current = { key, requestId: crypto.randomUUID() }
    const { requestId } = retryRequest.current
    void runOnce(async () => {
      try {
        await retryPublication.mutateAsync({ id, requestId })
      } catch {
        enqueueSnackbar(t('postError'), { variant: 'error' })
      }
    })
  }
  return (
    <Box sx={styles.root}>
      <InstagramConnectionCard />
      <Stack spacing={1.5}>
        {(job?.status === 'PUBLISHED' || (publications.isError && connection.data?.configured)) && (
          <Box>
            <Button
              disabled={busy || publications.isFetching}
              onClick={() => publications.refetch()}
            >
              {t('refreshStatus')}
            </Button>
            {job?.status === 'PUBLISHED' && (
              <Typography variant="caption" color="text.secondary" display="block">
                {t('checkInterval')}
              </Typography>
            )}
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
            {entry.permalink && entry.errorCode !== 'INSTAGRAM_MEDIA_UNAVAILABLE' && (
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
              reviewRequestId.current = crypto.randomUUID()
              setEditorReady(false)
              setSelected(images.slice(0, 20))
              setCaption(defaultCaption)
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
