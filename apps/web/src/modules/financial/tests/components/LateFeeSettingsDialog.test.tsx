import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/test/render'

import { LateFeeSettingsDialog } from '../../components/LateFeeSettingsDialog'
import { apiError } from '../fixtures/api-error'

const mocks = vi.hoisted(() => ({
  enqueueSnackbar: vi.fn(),
  session: { user: { id: 'owner' }, tenantId: 'tenant', role: 'OWNER' },
}))
vi.mock('../../services/financial-service', async () => ({
  financialService: (await import('../fixtures/mocks')).financialServiceMock,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: mocks.session, status: 'authenticated' }),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.enqueueSnackbar }) }))

const { financialServiceMock: service } = await import('../fixtures/mocks')

const savedSettings = {
  lateFeeRate: 2,
  monthlyInterestRate: 0.5,
  updatedAt: '2026-12-01T12:00:00Z',
}

function renderDialog(onClose = vi.fn()) {
  renderWithProviders(<LateFeeSettingsDialog open onClose={onClose} />)
  return onClose
}

beforeEach(() => {
  vi.resetAllMocks()
  service.getLateFeeSettings.mockResolvedValue(savedSettings)
})

describe('LateFeeSettingsDialog', () => {
  it('shows the saved rates with the decimal comma', async () => {
    renderDialog()

    expect(await screen.findByLabelText('Multa')).toHaveValue('2')
    expect(screen.getByLabelText('Juros ao mês')).toHaveValue('0,5')
    expect(screen.getByText(/Contratos sem taxa própria seguem estas taxas/)).toBeVisible()
  })

  it('saves the rates typed with a comma and closes', async () => {
    service.updateLateFeeSettings.mockResolvedValue({ ...savedSettings, lateFeeRate: 2.5 })
    const onClose = renderDialog()
    const lateFee = await screen.findByLabelText('Multa')

    await userEvent.clear(lateFee)
    await userEvent.type(lateFee, '2,5')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(service.updateLateFeeSettings).toHaveBeenCalledWith({
      lateFeeRate: 2.5,
      monthlyInterestRate: 0.5,
    })
    expect(onClose).toHaveBeenCalled()
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Encargos por atraso salvos', {
      variant: 'success',
    })
  })

  it('blocks rates above the limits and empty rates', async () => {
    renderDialog()
    const lateFee = await screen.findByLabelText('Multa')
    const interest = screen.getByLabelText('Juros ao mês')

    await userEvent.clear(lateFee)
    await userEvent.type(lateFee, '21')
    await userEvent.clear(interest)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('A multa vai até 20%')).toBeVisible()
    expect(screen.getByText('Informe a taxa (use 0 para não cobrar)')).toBeVisible()
    expect(service.updateLateFeeSettings).not.toHaveBeenCalled()
  })

  it('keeps the dialog open and shows the error when saving fails', async () => {
    service.updateLateFeeSettings.mockRejectedValue(apiError('FORBIDDEN', 403))
    const onClose = renderDialog()

    await screen.findByLabelText('Multa')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Você não tem permissão para esta ação.', {
      variant: 'error',
    })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('tells when the rates could not be loaded', async () => {
    service.getLateFeeSettings.mockRejectedValue(apiError('INTERNAL_ERROR', 500))
    renderDialog()

    expect(
      await screen.findByText('Não foi possível carregar as taxas. Feche e tente de novo.'),
    ).toBeVisible()
  })
})
