import type { ReactNode } from 'react'
import type { Control, FieldPath, FieldValues } from 'react-hook-form'

export type OptionCard = {
  value: string
  label: string
  hint?: string
}

export type RhfOptionCardsProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> = {
  control: Control<TFieldValues>
  name: TName
  label: ReactNode
  options: readonly OptionCard[]
  required?: boolean
  disabled?: boolean
  onValueChange?: (value: string) => void
}
