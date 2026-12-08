'use client'

import dynamic from 'next/dynamic'
import { Box, Button, Skeleton, Stack, Typography } from '@mui/material'
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined'
import { useTranslations } from 'next-intl'

import { propertyFeatureIcons } from '@shared/config/property-feature-icons'
import { isPropertyTypeCode, propertyTypeLabelKeys } from '../../config/property-types'
import { useShareLink } from '../../hooks/use-share-link'
import type { PropertyOverviewProps } from '../../types/property-detail'
import { getPropertyFeatureLabel } from '../../utils/property-feature-label'
import { styles as mapStyles } from '../../styles/property-detail-map.styles'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { styles } from '../../styles/property-overview.styles'
import { PropertyNegotiationSummary } from '@shared/components/ui/PropertyNegotiationSummary'

const PropertyDetailMap = dynamic(
  () => import('../PropertyDetailMap').then((module) => module.PropertyDetailMap),
  {
    ssr: false,
    loading: () => <Skeleton variant="rounded" sx={mapStyles.box} aria-busy="true" />,
  },
)

export function PropertyOverview({ property }: PropertyOverviewProps) {
  const t = useTranslations('marketplace.propertyDetail')
  const share = useShareLink()
  const categoryKey = isPropertyTypeCode(property.category)
    ? propertyTypeLabelKeys[property.category]
    : undefined

  return (
    <>
      <Stack direction="row" alignItems="center" spacing={1} sx={styles.stack}>
        <Typography sx={styles.typography}>{property.location}</Typography>
        <Typography sx={styles.typography2}>
          / {categoryKey ? t(`categories.${categoryKey}`) : property.category}
        </Typography>
      </Stack>

      <Typography variant="h3" component="h1" sx={styles.typography3}>
        {property.title}
      </Typography>

      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={styles.stack2}>
        <FavoriteButton propertyId={property.id} variant="detail" />
        <Button
          startIcon={<ShareOutlinedIcon />}
          variant="outlined"
          color="secondary"
          onClick={() => void share({ title: property.title, url: window.location.href })}
        >
          {t('share')}
        </Button>
      </Stack>

      <Box sx={styles.box}>
        {property.details.map((detail) => {
          const Icon = propertyFeatureIcons[detail.key]

          return (
            <Box key={detail.key} sx={styles.box2}>
              <Icon sx={styles.icon} />
              <Typography sx={styles.typography4}>{getPropertyFeatureLabel(detail, t)}</Typography>
            </Box>
          )
        })}
      </Box>

      <PropertyNegotiationSummary
        conditions={property.negotiationConditions}
        observation={property.negotiationTerms}
      />
      <Typography variant="h5" sx={styles.typography5}>
        {t('about')}
      </Typography>
      <Typography sx={styles.typography6}>{property.description}</Typography>

      <Typography variant="h5" sx={styles.typography5}>
        {t('location')}
      </Typography>
      <Typography sx={styles.typography7}>{property.address}</Typography>
      {property.mapCenter ? (
        <>
          <PropertyDetailMap
            key={`${property.mapCenter.latitude}:${property.mapCenter.longitude}`}
            latitude={property.mapCenter.latitude}
            longitude={property.mapCenter.longitude}
          />
          <Typography variant="caption" color="text.secondary">
            {t('mapApproximate')}
          </Typography>
        </>
      ) : (
        <Stack alignItems="flex-start" spacing={1}>
          <Typography color="text.secondary">{t('mapUnavailable')}</Typography>
          {property.address && (
            <Button
              component="a"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${property.address}, Brasil`)}`}
              target="_blank"
              rel="noopener noreferrer"
              variant="outlined"
            >
              {t('searchAddressOnMaps')}
            </Button>
          )}
        </Stack>
      )}
    </>
  )
}
