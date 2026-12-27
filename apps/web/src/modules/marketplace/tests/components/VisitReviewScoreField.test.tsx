import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { describe, expect, it } from 'vitest'

import { theme } from '@shared/theme/theme'

import { VisitReviewScoreField } from '../../components/visit-review/VisitReviewScoreField'
import type { VisitReviewFormInput } from '../../types/visit-review'

function FormHarness({ children, error }: { children: ReactNode; error?: string }) {
  const form = useForm<VisitReviewFormInput>({
    defaultValues: { broker: null, agency: 3, comment: '' },
    errors: error ? { broker: { type: 'custom', message: error } } : undefined,
  })
  return <FormProvider {...form}>{children}</FormProvider>
}

function renderField(error?: string) {
  render(
    <ThemeProvider theme={theme}>
      <FormHarness error={error}>
        <VisitReviewScoreField
          name="broker"
          role="Corretor(a)"
          personName="Ana Almeida"
          disabled={false}
        />
      </FormHarness>
    </ThemeProvider>,
  )
}

describe('VisitReviewScoreField', () => {
  it('names the group after the person and each star for screen readers', () => {
    renderField()

    expect(screen.getByRole('radiogroup', { name: 'Ana Almeida' })).toBeVisible()
    expect(screen.getByRole('radio', { name: '1 estrela' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '5 estrelas' })).toBeInTheDocument()
  })

  it('shows the word for the chosen score', () => {
    renderField()

    fireEvent.click(screen.getByRole('radio', { name: '4 estrelas' }))

    expect(screen.getByRole('radio', { name: '4 estrelas' })).toBeChecked()
    expect(screen.getByText('Bom')).toBeVisible()
  })

  it('shows the validation message under the stars', () => {
    renderField('Escolha de 1 a 5 estrelas')

    expect(screen.getByText('Escolha de 1 a 5 estrelas')).toBeVisible()
  })
})
