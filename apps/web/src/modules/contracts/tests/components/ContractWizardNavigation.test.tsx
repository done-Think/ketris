import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ContractActions } from '../../components/ContractActions'
import { ContractStepsNav } from '../../components/ContractStepsNav'

describe('contract wizard navigation', () => {
  it('prevents selecting a step that is not unlocked yet and allows going back to the previous step', () => {
    const select = vi.fn()
    render(<ContractStepsNav activeStepIndex={1} maxStepIndex={1} onStepSelect={select} />)
    const opportunity = screen.getByRole('button', { name: /Oportunidade/i })
    const conditions = screen.getByRole('button', { name: /Condições/i })
    expect(conditions).toBeDisabled()
    fireEvent.click(opportunity)
    expect(select).toHaveBeenCalledWith(0)
    fireEvent.click(conditions)
    expect(select).toHaveBeenCalledTimes(1)
  })

  it('shows step progress and blocks the final submit while saving', () => {
    const next = vi.fn(),
      previous = vi.fn()
    const { rerender } = render(
      <ContractActions
        lastStep={false}
        isSubmitting={false}
        onNextStep={next}
        onPreviousStep={previous}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Próximo passo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(next).toHaveBeenCalledOnce()
    expect(previous).toHaveBeenCalledOnce()
    rerender(<ContractActions lastStep isSubmitting onNextStep={next} onPreviousStep={previous} />)
    expect(screen.getByRole('button', { name: 'Gerar contrato' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    expect(next).toHaveBeenCalledOnce()
  })
})
