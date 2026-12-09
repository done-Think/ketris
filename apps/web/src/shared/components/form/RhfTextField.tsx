'use client'

import { TextField } from '@mui/material'
import { useHydrated } from '@shared/hooks/use-hydrated'
import { Controller, type FieldPath, type FieldValues } from 'react-hook-form'

import type { RhfTextFieldProps } from '@shared/types'

export function RhfTextField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  rules,
  shouldUnregister,
  disabled,
  slotProps,
  inputProps,
  ...textFieldProps
}: RhfTextFieldProps<TFieldValues, TName>) {
  const hydrated = useHydrated()
  return (
    <Controller
      control={control}
      name={name}
      rules={rules}
      shouldUnregister={shouldUnregister}
      render={({ field, fieldState }) => (
        <TextField
          {...textFieldProps}
          {...field}
          disabled={disabled}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? textFieldProps.helperText}
          slotProps={{
            ...slotProps,
            htmlInput: {
              ...inputProps,
              ...(typeof slotProps?.htmlInput === 'object' ? slotProps.htmlInput : undefined),
              ...(hydrated ? {} : { readOnly: true }),
            },
          }}
        />
      )}
    />
  )
}
