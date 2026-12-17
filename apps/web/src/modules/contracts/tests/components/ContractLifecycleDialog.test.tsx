import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ContractLifecycleDialog } from '../../components/contract-detail/ContractLifecycleDialog'
import { ContractDetailHeader } from '../../components/contract-detail/ContractDetailHeader'
import { apiContractFixture } from '../fixtures/contract'

const contract = {
  amount: 2500,
  startDate: '2031-01-01T00:00:00.000Z',
  endDate: '2032-01-01T00:00:00.000Z',
  guaranteeType: 'DEPOSIT' as const,
  documents: [
    {
      id: 'doc-1',
      name: 'aditivo-assinado.pdf',
    },
  ] as Parameters<typeof ContractLifecycleDialog>[0]['contract']['documents'],
}

function show(
  mode: Parameters<typeof ContractLifecycleDialog>[0]['mode'],
  overrides: Partial<Parameters<typeof ContractLifecycleDialog>[0]> = {},
) {
  const onConfirm = vi.fn()
  render(
    <ContractLifecycleDialog
      mode={mode}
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

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('ContractLifecycleDialog', () => {
  describe('renewal', () => {
    it('requires a new end date after the current one', async () => {
      const { onConfirm } = show('renewal')
      submit('Renovar')
      expect(await screen.findByText('Informe o novo término.')).toBeInTheDocument()
      change('Novo término', '2031-12-01')
      submit('Renovar')
      expect(
        await screen.findByText('O novo término deve ser posterior ao atual.'),
      ).toBeInTheDocument()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('submits the new end date and the amount of the new period', async () => {
      const { onConfirm } = show('renewal')
      change('Novo término', '2033-01-01')
      change('Aluguel do novo período', '290000')
      submit('Renovar')
      await waitFor(() =>
        expect(onConfirm).toHaveBeenCalledWith(
          expect.objectContaining({ endDate: '2033-01-01', amount: 2900 }),
        ),
      )
    })
  })

  describe('amendment', () => {
    it('refuses an amendment that changes nothing', async () => {
      const { onConfirm } = show('amendment')
      change('Motivo', 'Ajuste')
      submit('Registrar aditivo')
      expect(
        await screen.findByText('Altere o valor, a garantia ou anexe o documento do aditivo.'),
      ).toBeInTheDocument()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('requires an effective date within the period when the amount changes, and a reason', async () => {
      const { onConfirm } = show('amendment')
      change('Novo valor do aluguel', '290000')
      change('Vigência do novo valor', '2033-02-01')
      submit('Registrar aditivo')
      expect(
        await screen.findByText('A vigência deve estar dentro do período do contrato.'),
      ).toBeInTheDocument()
      expect(screen.getByText('Informe o motivo.')).toBeInTheDocument()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('submits the amount, effective date and reason', async () => {
      const { onConfirm } = show('amendment')
      change('Novo valor do aluguel', '290000')
      change('Vigência do novo valor', '2031-09-01')
      change('Motivo', 'Acordo entre as partes')
      submit('Registrar aditivo')
      await waitFor(() =>
        expect(onConfirm).toHaveBeenCalledWith(
          expect.objectContaining({
            amount: 2900,
            effectiveFrom: '2031-09-01',
            reason: 'Acordo entre as partes',
          }),
        ),
      )
    })
  })

  describe('termination', () => {
    it('requires a move-out date and a reason', async () => {
      const { onConfirm } = show('termination')
      submit('Registrar distrato')
      expect(await screen.findByText('Informe a data de saída.')).toBeInTheDocument()
      expect(screen.getByText('Informe o motivo.')).toBeInTheDocument()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('submits the move-out, the agreed penalty and the penalty charge', async () => {
      const { onConfirm } = show('termination')
      change('Data de saída', '2031-07-01')
      change('Motivo', 'Mudança de cidade')
      submit('Registrar distrato')
      await waitFor(() =>
        expect(onConfirm).toHaveBeenCalledWith(
          expect.objectContaining({
            exitDate: '2031-07-01',
            reason: 'Mudança de cidade',
            penaltyMonths: 3,
            chargePenalty: true,
          }),
        ),
      )
    })
  })
})

describe('lifecycle actions in the contract header', () => {
  const props = {
    readOnly: false,
    canEdit: false,
    canCancel: false,
    canClose: false,
    canAdjustRent: false,
    busy: false,
    onEdit: vi.fn(),
    onCancel: vi.fn(),
    onClose: vi.fn(),
    onAdjustRent: vi.fn(),
    onRenew: vi.fn(),
    onAmend: vi.fn(),
    onTerminate: vi.fn(),
  }

  it('shows renew, amendment and termination when allowed and triggers each action', () => {
    render(
      <ContractDetailHeader
        {...props}
        contract={apiContractFixture() as never}
        canRenew
        canAmend
        canTerminate
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Renovar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Aditivo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Distrato' }))
    expect(props.onRenew).toHaveBeenCalledTimes(1)
    expect(props.onAmend).toHaveBeenCalledTimes(1)
    expect(props.onTerminate).toHaveBeenCalledTimes(1)
  })

  it('hides the actions when the contract is not active', () => {
    render(
      <ContractDetailHeader
        {...props}
        contract={apiContractFixture() as never}
        canRenew={false}
        canAmend={false}
        canTerminate={false}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Renovar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Distrato' })).not.toBeInTheDocument()
  })
})
