import { styles } from '../styles/create-property-publishing-step-fields.styles'
import { Controller } from 'react-hook-form'
import { Checkbox, FormControlLabel, Stack } from '@mui/material'
import { useTranslations } from 'next-intl'

import { createPropertyPublishingOptions } from '../config/dashboard-property-ui'
import type { CreatePropertyPublishingStepFieldsProps } from '../types/dashboard-property'
import { PropertyInstagramReview } from './PropertyInstagramReview'

export function CreatePropertyPublishingStepFields({
  control,
  renderInstagramReview,
}: CreatePropertyPublishingStepFieldsProps) {
  const t = useTranslations('properties.create')

  return (
    <Stack spacing={1.6}>
      {createPropertyPublishingOptions.map((option) => (
        <Controller
          key={option}
          control={control}
          name="publishingOptions"
          render={({ field }) => {
            const selected = field.value ?? []
            const checked = selected.includes(option)

            return (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={checked}
                    size="small"
                    onChange={(event) => {
                      field.onChange(
                        event.target.checked
                          ? [...selected, option]
                          : selected.filter((item) => item !== option),
                      )
                    }}
                  />
                }
                label={t(`publishingOptions.${option}`)}
                sx={styles.formControlLabel}
              />
            )
          }}
        />
      ))}
      {renderInstagramReview ? (
        <PropertyInstagramReview control={control} renderInstagramReview={renderInstagramReview} />
      ) : null}
    </Stack>
  )
}
