import { Autocomplete, CircularProgress, TextField } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { useContracts } from '@/modules/contracts/hooks/use-contracts'
import { useDebouncedValue } from '@shared/hooks/use-debounced-value'

import type { ChargeContractOption, ChargeContractPickerProps } from '../types/charge'

function optionLabel(option: ChargeContractOption): string {
  return [option.code, option.propertyTitle, option.tenantName].filter(Boolean).join(' · ')
}

export function ChargeContractPicker({ value, disabled, onChange }: ChargeContractPickerProps) {
  const t = useTranslations('charges.formDialog.contractPicker')
  const [input, setInput] = useState('')
  const search = useDebouncedValue(input.trim())
  const query = useContracts({
    status: 'ACTIVE',
    pageSize: 20,
    ...(search ? { search } : {}),
  })
  const options: ChargeContractOption[] = (query.data?.items ?? []).map((item) => ({
    id: item.id,
    code: item.code,
    propertyTitle: item.propertyTitle,
    tenantName: item.tenantName,
  }))

  return (
    <Autocomplete
      value={value}
      options={options}
      disabled={disabled}
      onChange={(_event, next) => onChange(next)}
      onInputChange={(_event, next, reason) => {
        if (reason === 'input' || reason === 'clear') setInput(next)
      }}
      filterOptions={(items) => items}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      getOptionKey={(option) => option.id}
      getOptionLabel={optionLabel}
      loading={query.isFetching}
      loadingText={t('loading')}
      noOptionsText={query.isError ? t('loadError') : t('empty')}
      clearText={t('clear')}
      openText={t('open')}
      closeText={t('close')}
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('label')}
          helperText={t('help')}
          slotProps={{
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {query.isFetching ? <CircularProgress size={16} /> : null}
                  {params.InputProps.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  )
}
