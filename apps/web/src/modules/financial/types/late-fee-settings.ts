import type { Control } from 'react-hook-form'

export interface LateFeeSettingsFormValues {
  lateFeeRate: string
  monthlyInterestRate: string
}

export interface LateFeeSettingsDialogProps {
  open: boolean
  onClose: () => void
}

export interface LateFeeSettingsContentProps {
  onClose: () => void
}

export interface LateFeeSettingsFormProps {
  values: LateFeeSettingsFormValues
  onClose: () => void
}

export interface LateFeeRateFieldProps {
  control: Control<LateFeeSettingsFormValues>
  name: keyof LateFeeSettingsFormValues
  label: string
  hint: string
}
