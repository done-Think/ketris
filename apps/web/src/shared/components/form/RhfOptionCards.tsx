'use client'

import {
  Box,
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material'
import { useId } from 'react'
import { Controller, type FieldPath, type FieldValues } from 'react-hook-form'

import { optionCardSx, optionCardsStyles } from '@shared/styles/option-cards.styles'
import type { RhfOptionCardsProps } from '@shared/types/option-cards'

export function RhfOptionCards<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  options,
  required = false,
  disabled = false,
  onValueChange,
}: RhfOptionCardsProps<TFieldValues, TName>) {
  const labelId = useId()

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormControl error={Boolean(fieldState.error)} disabled={disabled} fullWidth>
          <FormLabel id={labelId} sx={optionCardsStyles.label}>
            {label}
            {required ? (
              <Box component="span" sx={optionCardsStyles.required} aria-hidden>
                *
              </Box>
            ) : null}
          </FormLabel>
          <RadioGroup
            ref={field.ref}
            aria-labelledby={labelId}
            name={field.name}
            value={field.value ?? ''}
            onChange={(_, value) => {
              field.onChange(value)
              onValueChange?.(value)
            }}
            onBlur={field.onBlur}
            sx={optionCardsStyles.group}
          >
            {options.map((option) => (
              <FormControlLabel
                key={option.value}
                value={option.value}
                control={<Radio />}
                sx={optionCardSx(field.value === option.value)}
                label={
                  <Box sx={optionCardsStyles.text}>
                    <Typography component="span" sx={optionCardsStyles.optionLabel}>
                      {option.label}
                    </Typography>
                    {option.hint ? (
                      <Typography component="span" sx={optionCardsStyles.optionHint}>
                        {option.hint}
                      </Typography>
                    ) : null}
                  </Box>
                }
              />
            ))}
          </RadioGroup>
          {fieldState.error?.message ? (
            <FormHelperText sx={optionCardsStyles.error}>{fieldState.error.message}</FormHelperText>
          ) : null}
        </FormControl>
      )}
    />
  )
}
