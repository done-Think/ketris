import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SubscriptionStartError } from '../../components/SubscriptionStartError'
import { renderWithProviders } from '@/test/render'

function conflict(code: string) {
  return { isAxiosError: true, response: { status: 409, data: { error: { code } } } }
}

describe('SubscriptionStartError', () => {
  it.each([
    ['ACCESS_PAYMENT_IN_ANALYSIS', 'Seu pagamento está em análise. Aguarde a confirmação.'],
    ['ACCESS_PAYMENT_CHANGED', 'A cobrança foi atualizada. Tente pagar de novo.'],
  ])('shows the translated text for %s', (code, text) => {
    renderWithProviders(<SubscriptionStartError error={conflict(code)} />)

    expect(screen.getByRole('alert')).toHaveTextContent(text)
  })
})
