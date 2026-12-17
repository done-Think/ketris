import { describe, expect, it } from 'vitest'

import { updateLateFeeSettingsRequestSchema } from '../../schemas/late-fee-settings.schema'

const parse = (body: unknown) => updateLateFeeSettingsRequestSchema.safeParse(body).success

describe('updateLateFeeSettingsRequestSchema', () => {
  it('aceita os limites exatos e valores com 2 casas', () => {
    expect(parse({ lateFeeRate: 0, monthlyInterestRate: 0 })).toBe(true)
    expect(parse({ lateFeeRate: 20, monthlyInterestRate: 10 })).toBe(true)
    expect(parse({ lateFeeRate: 2.5, monthlyInterestRate: 0.33 })).toBe(true)
  })

  it.each<[unknown, string]>([
    [{ lateFeeRate: 20.01, monthlyInterestRate: 1 }, 'multa acima de 20%'],
    [{ lateFeeRate: 2, monthlyInterestRate: 10.01 }, 'juros acima de 10%'],
    [{ lateFeeRate: -1, monthlyInterestRate: 1 }, 'multa negativa'],
    [{ lateFeeRate: 2.555, monthlyInterestRate: 1 }, 'mais de 2 casas'],
    [{ lateFeeRate: 2 }, 'campo faltando'],
    [{ lateFeeRate: '2', monthlyInterestRate: 1 }, 'texto no lugar de número'],
    [{ lateFeeRate: 2, monthlyInterestRate: 1, tenantId: 'outro' }, 'campo a mais'],
  ])('recusa %o (%s)', (body) => {
    expect(parse(body)).toBe(false)
  })
})
