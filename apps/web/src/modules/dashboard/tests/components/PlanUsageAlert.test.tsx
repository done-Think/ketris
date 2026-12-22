import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PlanUsageAlert } from '../../components/PlanUsageAlert'
import type { ApiPlanCapacity } from '../../types/tenant-plan'
import { apiTenantPlan } from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

function renderAlert(capacity: Partial<ApiPlanCapacity>) {
  return renderWithProviders(
    <PlanUsageAlert capacity={{ ...apiTenantPlan.capacity, ...capacity }} />,
  )
}

describe('PlanUsageAlert', () => {
  it('shows nothing when the plan still has room', () => {
    const { container } = renderAlert({ used: 1, includedUnits: 10, state: 'AVAILABLE' })

    expect(container).toBeEmptyDOMElement()
  })

  it('warns how many slots are left near the limit', () => {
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

  it('says that new records are blocked on a plan without overage', () => {
    renderAlert({})

    expect(screen.getByRole('alert')).toHaveTextContent(
      'A conta atingiu o limite de imóveis do plano. Novos cadastros ficam bloqueados.',
    )
  })

  it('says that the extra goes into the monthly fee when the plan charges overage', () => {
    renderAlert({ blocksOverage: false })

    expect(
      screen.getByText(
        'A conta passou do incluído no plano. Cada imóvel extra entra na mensalidade.',
      ),
    ).toBeInTheDocument()
  })
})
