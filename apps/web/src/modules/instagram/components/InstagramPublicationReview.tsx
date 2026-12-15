'use client'

import { Alert, Checkbox, FormControlLabel, Stack } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { useInstagramConnection } from '../hooks/use-instagram'
import type { InstagramPublicationReviewProps } from '../types/instagram'
import { canConnectInstagram } from '../utils/instagram-access'
import { InstagramPostEditor } from './InstagramPostEditor'
import { styles } from '../styles/instagram-publication-review.styles'

export function InstagramPublicationReview(props: InstagramPublicationReviewProps) {
  const { data: session } = useSession()
  return canConnectInstagram(session?.role) ? (
    <PersonalInstagramPublicationReview {...props} />
  ) : null
}

function PersonalInstagramPublicationReview({
  enabled,
  onEnabledChange,
  caption,
  onCaptionChange,
  selected,
  onSelectionChange,
  crops,
  onCropsChange,
  images,
  defaultCaption,
  websiteSelected,
  websiteRequirement = 'selected',
  photosError,
}: InstagramPublicationReviewProps) {
  const t = useTranslations('properties.instagram')
  const connection = useInstagramConnection()
  const connected = Boolean(connection.data?.connected && !connection.data.expired)
  const canPublish = connected && websiteSelected
  const requirementHint =
    websiteRequirement === 'selected'
      ? 'connectFirst'
      : websiteSelected
        ? 'connectAccountFirst'
        : 'publishWebsiteFirst'
  return (
    <Stack spacing={2}>
      <FormControlLabel
        label={t('alsoPublish')}
        sx={styles.publishOption}
        control={
          <Checkbox
            checked={enabled}
            size="small"
            disabled={!canPublish}
            onChange={(_, checked) => {
              onEnabledChange(checked)
              if (!checked) return
              onSelectionChange(images.slice(0, 20))
              if (!caption) onCaptionChange(defaultCaption)
            }}
          />
        }
      />
      {!canPublish && <Alert severity="info">{t(requirementHint)}</Alert>}
      {enabled && (
        <>
          <Alert severity="info">
            {t('target', { username: connection.data?.username ?? '' })}
          </Alert>
          <InstagramPostEditor
            crops={crops}
            onCropsChange={onCropsChange}
            images={images}
            selected={selected}
            caption={caption}
            onSelectionChange={onSelectionChange}
            onCaptionChange={onCaptionChange}
          />
          {photosError && <Alert severity="error">{t('choosePhotos')}</Alert>}
        </>
      )}
    </Stack>
  )
}
