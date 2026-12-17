import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ContractRentAdjustmentDialog } from '../../components/contract-detail/ContractRentAdjustmentDialog'
import { ContractDetailHeader } from '../../components/contract-detail/ContractDetailHeader'
import { apiContractFixture } from '../fixtures/contract'

const contract = {
  amount: 2500,
  startDate: '2031-01-01T00:00:00.000Z',
  endDate: '2032-01-01T00:00:00.000Z',
}

function show(overrides: Partial<Parameters<typeof ContractRentAdjustmentDialog>[0]> = {}) {
  const onConfirm = vi.fn()
  render(
    <ContractRentAdjustmentDialog
      contract={contract}
      pending={false}
      error={null}
      onClose={vi.fn()}
      onConfirm={onConfirm}
      {...overrides}
    />,
  )
  return { onConfirm }
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Registrar reajuste' }))
const setDate = (value: string) =>
  fireEvent.change(screen.getByLabelText('Vigência'), { target: { value } })
const setAmount = (value: string) =>
  fireEvent.change(screen.getByLabelText('Novo valor do aluguel'), { target: { value } })

describe('ContractRentAdjustmentDialog', () => {
  it('explains that the parties decide the amount and that they will be notified by e-mail', () => {
    show()
    expect(screen.getByText(/todas as partes são avisadas por e-mail/)).toBeInTheDocument()
  })

  it('requires an effective date and an amount different from the current one before submitting', async () => {
    const { onConfirm } = show()
    submit()
    expect(await screen.findByText('Informe a vigência.')).toBeInTheDocument()
    expect(screen.getByText('O novo valor é igual ao aluguel atual.')).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('refuses an effective date outside the contract period', async () => {
    const { onConfirm } = show()
    setAmount('290000')
    setDate('2032-02-01')
    submit()
    expect(
      await screen.findByText('A vigência deve estar dentro do período do contrato.'),
    ).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('submits the given amount, effective date and note', async () => {
    const { onConfirm } = show()
    setAmount('290000')
    setDate('2031-06-01')
    fireEvent.change(screen.getByLabelText('Observação (opcional)'), {
      target: { value: 'IPCA do período' },
    })
    submit()
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({
        amount: 2900,
        effectiveFrom: '2031-06-01',
        reason: 'IPCA do período',
      }),
    )
  })

  it('shows the API error and locks the buttons while saving', () => {
    show({ pending: true })
    expect(screen.getByRole('button', { name: 'Registrar reajuste' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled()
  })
})

describe('ContractDetailHeader rent adjustment', () => {
  const props = {
    contract: {} as never,
    readOnly: false,
    canEdit: false,
    canCancel: false,
    canClose: true,
    busy: false,
    onEdit: vi.fn(),
    onCancel: vi.fn(),
    onClose: vi.fn(),
    onAdjustRent: vi.fn(),
    canRenew: false,
    canAmend: false,
    canTerminate: false,
    onRenew: vi.fn(),
    onAmend: vi.fn(),
    onTerminate: vi.fn(),
  }

  it('offers "Reajustar aluguel" only when the contract allows it', () => {
    const { rerender } = render(
      <ContractDetailHeader {...props} contract={apiContractFixture() as never} canAdjustRent />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reajustar aluguel' }))
    expect(props.onAdjustRent).toHaveBeenCalledTimes(1)
    rerender(
      <ContractDetailHeader
        {...props}
        contract={apiContractFixture() as never}
        canAdjustRent={false}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Reajustar aluguel' })).not.toBeInTheDocument()
  })
})
