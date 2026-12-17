import { createTranslator } from 'next-intl'
import { expect, it } from 'vitest'

import messages from '@/i18n/messages/pt-BR/contracts.json'

import { contractHistoryFields } from '../../utils/contract-history-fields'

it('nomeia as taxas de atraso alteradas no histórico do contrato', () => {
  const t = createTranslator({ locale: 'pt-BR', messages: { contracts: messages } })

  expect(
    contractHistoryFields(['amount', 'lateFeeRate', 'monthlyInterestRate'], (key) =>
      t(`contracts.history.${key}`),
    ),
  ).toBe('Valor, Multa por atraso, Juros por atraso')
})
