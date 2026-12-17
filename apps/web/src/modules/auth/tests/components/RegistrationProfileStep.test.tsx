import { render, screen } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RegistrationProfileStep } from '../../components/RegistrationProfileStep'

const continueMock = vi.fn()

function renderProfileStep(isAdvancing = false) {
  return render(<RegistrationProfileStep isAdvancing={isAdvancing} onContinue={continueMock} />)
}

describe('RegistrationProfileStep', () => {
  beforeEach(() => {
    continueMock.mockClear()
  })

  it('shows the profiles and starts with property owner selected', () => {
    renderProfileStep()

    expect(screen.getByRole('heading', { name: 'Qual é o seu perfil?' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(6)
    expect(screen.getByRole('radio', { name: 'Proprietário' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled()
  })

  it.each(['Corretor', 'Imobiliária', 'Construtora', 'Administradora de condomínios', 'Locatário'])(
    'allows selecting the %s profile through the whole box',
    async (profileName) => {
      const user = setupUser()
      renderProfileStep()

      await user.click(screen.getByRole('radio', { name: profileName }))

      expect(screen.getByRole('radio', { name: profileName })).toBeChecked()
      expect(screen.getByRole('radio', { name: 'Proprietário' })).not.toBeChecked()
    },
  )

  it('allows changing the selection with the keyboard', async () => {
    const user = setupUser()
    renderProfileStep()

    const ownerOption = screen.getByRole('radio', { name: 'Proprietário' })
    await user.click(ownerOption)
    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('radio', { name: 'Corretor' })).toBeChecked()
  })

  it('passes the selected profile on when moving on', async () => {
    const user = setupUser()
    renderProfileStep()

    await user.click(screen.getByRole('radio', { name: 'Imobiliária' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(continueMock).toHaveBeenCalledWith('agency')
  })

  it('blocks repeated clicks during the transition', () => {
    renderProfileStep(true)

    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  })
})
