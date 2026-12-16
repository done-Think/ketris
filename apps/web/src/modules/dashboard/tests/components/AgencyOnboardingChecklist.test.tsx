import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AgencyOnboardingChecklist } from '../../components/AgencyOnboardingChecklist'
import { apiAgencyOnboarding } from '../fixtures/dashboard'
import { renderWithProviders } from '@/test/render'

function renderChecklist(dismissing = false) {
  const onDismiss = vi.fn()
  renderWithProviders(
    <AgencyOnboardingChecklist
      onboarding={apiAgencyOnboarding}
      dismissing={dismissing}
      onDismiss={onDismiss}
    />,
  )

  return { onDismiss }
}

describe('AgencyOnboardingChecklist', () => {
  it('mostra o progresso e os quatro passos na ordem', () => {
    renderChecklist()

    expect(screen.getByRole('heading', { name: 'Primeiros passos' })).toBeInTheDocument()
    expect(screen.getByText('1 de 4 concluídos')).toBeInTheDocument()
    expect(
      screen.getByRole('progressbar', { name: 'Progresso dos primeiros passos' }),
    ).toHaveAttribute('aria-valuenow', '25')
    expect(
      within(screen.getByRole('list'))
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual([
      'Publicar o perfil da imobiliária',
      'Convidar a equipe',
      'Cadastrar o primeiro imóvel',
      'Criar o primeiro contrato',
    ])
  })

  it('marca o passo concluído sem botão e leva cada pendente para a tela certa', () => {
    renderChecklist()

    expect(screen.getByText('Concluído')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar o perfil' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Convidar corretores' })).toHaveAttribute(
      'href',
      '/dashboard/team',
    )
    expect(screen.getByRole('link', { name: 'Cadastrar imóvel' })).toHaveAttribute(
      'href',
      '/dashboard/properties/new',
    )
    expect(screen.getByRole('link', { name: 'Novo contrato' })).toHaveAttribute(
      'href',
      '/dashboard/contracts/new',
    )
  })

  it('chama a dispensa ao clicar em Dispensar', async () => {
    const { onDismiss } = renderChecklist()

    await userEvent.click(screen.getByRole('button', { name: 'Dispensar' }))

    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('desativa o Dispensar enquanto a dispensa está sendo gravada', () => {
    renderChecklist(true)

    expect(screen.getByRole('button', { name: 'Dispensar' })).toBeDisabled()
  })
})
