import { Box, InputAdornment, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'

import { RhfTextField } from '@shared/components/form'

import { lateFeeRateFieldNames } from '../../config/contract-fields'
import { contractTextFieldSx } from '../../styles/contract-form.styles'
import { styles } from '../../styles/shared.styles'
import { lateFeeFieldsStyles } from '../../styles/contract-late-fee-fields.styles'
import type { ContractStepControlProps } from '../../types/contract'

export function ContractLateFeeFields({ control }: ContractStepControlProps) {
  const t = useTranslations('contracts.wizard.conditions.lateFees')

  return (
    <Box>
      <Typography sx={lateFeeFieldsStyles.hint}>{t('description')}</Typography>
      <Box sx={styles.box2}>
        {lateFeeRateFieldNames.map((name) => (
          <RhfTextField
            key={name}
            control={control}
            name={name}
            label={t(`${name}.label`)}
            placeholder={t('defaultPlaceholder')}
            helperText={t(`${name}.hint`)}
            fullWidth
            inputProps={{ inputMode: 'decimal' }}
            InputLabelProps={{ shrink: true }}
            slotProps={{
              input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
            }}
            sx={contractTextFieldSx}
          />
        ))}
      </Box>
    </Box>
  )
}
