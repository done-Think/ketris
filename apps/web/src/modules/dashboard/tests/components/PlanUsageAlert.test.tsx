import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PlanUsageAlert } from '../../components/PlanUsageAlert'
import type { ApiPlanCapacity } from '../../types/tenant-plan'
import { apiTenantPlan } from '../fixtures/dashboard'
import { renderWithProviders } from '../fixtures/render'

function renderAlert(capacity: Partial<ApiPlanCapacity>) {
  return renderWithProviders(
    <PlanUsageAlert capacity={{ ...apiTenantPlan.capacity, ...capacity }} />,
  )
}

describe('PlanUsageAlert', () => {
  it('não mostra nada com folga no plano', () => {
    const { container } = renderAlert({ used: 1, includedUnits: 10, state: 'AVAILABLE' })

    expect(container).toBeEmptyDOMElement()
  })

  it('avisa quantas vagas restam perto do limite', () => {
    renderAlert({
      usageUnit: 'BROKERS',
      used: 9,
      includedUnits: 10,
      remainingUnits: 1,
      state: 'NEAR_LIMIT',
    })

    expect(
      screen.getByText('Sua conta está perto do limite do plano: resta 1 vaga de corretores.'),
    ).toBeInTheDocument()
  })

  it('diz que novos cadastros ficam bloqueados no plano sem excedente', () => {
    renderAlert({})

    expect(screen.getByRole('alert')).toHaveTextContent(
      'A conta atingiu o limite de imóveis do plano. Novos cadastros ficam bloqueados.',
    )
  })

  it('diz que o extra entra na mensalidade quando o plano cobra excedente', () => {
    renderAlert({ blocksOverage: false })

    expect(
      screen.getByText(
        'A conta passou do incluído no plano. Cada imóvel extra entra na mensalidade.',
      ),
    ).toBeInTheDocument()
  })
})
