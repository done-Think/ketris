'use client'

import * as ratingStyles from '../styles/maintenance-provider-rating.styles'

import { Alert, Autocomplete, Box, Button, Chip, Stack, TextField, Typography } from '@mui/material'
import { useDebouncedValue } from '@shared/hooks/use-debounced-value'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Controller } from 'react-hook-form'
import { useMaintenanceProviderOptions } from '../hooks/use-maintenance-providers'
import type { MaintenanceProviderPickerProps } from '../types/maintenance-workflow'
import { providerRatingTone } from '../utils/maintenance-review'
import { withoutReplacedProvider } from '../utils/maintenance-workflow'
import { MaintenanceProviderAvatar } from './MaintenanceProviderAvatar'
import { MaintenanceProviderRatingPill } from './MaintenanceProviderRatingPill'
import { MaintenanceProviderRatingSummary } from './MaintenanceProviderRatingSummary'

export function MaintenanceProviderPicker({
  control,
  ticketId,
  replacedProviderId,
}: MaintenanceProviderPickerProps) {
  const t = useTranslations('dashboard.maintenance.providers')
  const ratingT = useTranslations('dashboard.maintenance.providerRatings')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const query = useMaintenanceProviderOptions(ticketId, debouncedSearch)
  const options = withoutReplacedProvider(
    query.data?.pages.flatMap((page) => page.items) ?? [],
    replacedProviderId,
  )
  const ratings = new Map(options.map((option) => [option.id, option.rating]))
  const bestRatedId =
    providerRatingTone(options[0]?.rating ?? null) === 'rated' ? options[0]?.id : undefined
  return (
    <Stack spacing={1}>
      <Controller
        control={control}
        name="catalogProvider"
        render={({ field, fieldState }) => (
          <Autocomplete
            value={field.value}
            options={options}
            onChange={(_event, value) => field.onChange(value)}
            onBlur={field.onBlur}
            onInputChange={(_event, value, reason) => {
              if (reason === 'input' || reason === 'clear') setSearch(value)
            }}
            getOptionLabel={(item) => item.name}
            renderOption={({ key, ...props }, item) => (
              <Box component="li" key={key} {...props}>
                <Box sx={ratingStyles.optionSx}>
                  <MaintenanceProviderAvatar
                    name={item.name}
                    rating={ratings.get(item.id) ?? null}
                    small
                  />
                  <Box sx={ratingStyles.providerTextSx}>
                    <Typography component="span" sx={ratingStyles.providerNameSx}>
                      {item.name}
                    </Typography>
                    {item.id === bestRatedId && (
                      <Chip
                        size="small"
                        color="success"
                        label={ratingT('bestRated')}
                        sx={ratingStyles.bestChipSx}
                      />
                    )}
                    <MaintenanceProviderRatingSummary rating={ratings.get(item.id) ?? null} />
                  </Box>
                  <MaintenanceProviderRatingPill rating={ratings.get(item.id) ?? null} />
                </Box>
              </Box>
            )}
            isOptionEqualToValue={(item, value) => item.id === value.id}
            filterOptions={(items) => items}
            loading={query.isFetching}
            loadingText={t('loading')}
            noOptionsText={t('empty')}
            openText={t('open')}
            closeText={t('closeOptions')}
            clearText={t('clear')}
            renderInput={(params) => (
              <TextField
                {...params}
                inputRef={field.ref}
                label={t('select')}
                helperText={fieldState.error?.message ?? t('selectHelp')}
                error={Boolean(fieldState.error)}
              />
            )}
          />
        )}
      />
      {query.isError && (
        <Alert
          severity="error"
          action={<Button onClick={() => query.refetch()}>{t('retry')}</Button>}
        >
          {t('loadError')}
        </Alert>
      )}
      {query.hasNextPage && (
        <Button disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          {t('loadMore')}
        </Button>
      )}
    </Stack>
  )
}
