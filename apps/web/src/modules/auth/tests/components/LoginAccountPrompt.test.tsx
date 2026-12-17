import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LoginAccountPrompt } from '../../components/LoginAccountPrompt'

describe('LoginAccountPrompt', () => {
  it('sends account creation to the registration route', () => {
    render(<LoginAccountPrompt />)

    expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/register')
  })
})
