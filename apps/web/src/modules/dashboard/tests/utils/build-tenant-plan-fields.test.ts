import { describe, expect, it } from 'vitest'

import { buildTenantPlanFields } from '../../utils/build-tenant-plan-fields'
import { apiTenantPlan } from '../fixtures/dashboard'

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${JSON.stringify(values)}` : key
const money = (value: number) => `R$ ${value.toFixed(2)}`

describe('buildTenantPlanFields', () => {
  it('monta as linhas do plano que bloqueia o excedente', () => {
    expect(buildTenantPlanFields({ plan: apiTenantPlan, t, money })).toEqual([
      {
        label: 'fields.accountType',
        value: 'accountTypeValue:{"accountType":"INDIVIDUAL"}',
      },
      { label: 'fields.monthlyPrice', value: 'R$ 49.99' },
      {
        label: 'fields.usage',
        value: 'usageValue:{"unit":"PROPERTIES","used":2,"included":2}',
      },
      { label: 'fields.extraUnitPrice', value: 'noOverage' },
      { label: 'fields.estimatedCharge', value: 'R$ 49.99' },
    ])
  })

  it('mostra o preço da unidade extra e a mensalidade com os extras quando o plano cobra excedente', () => {
    const fields = buildTenantPlanFields({
      plan: {
        ...apiTenantPlan,
        accountType: 'AGENCY',
        monthlyPrice: 199.99,
        extraUnitPrice: 19.99,
        capacity: { ...apiTenantPlan.capacity, usageUnit: 'BROKERS', blocksOverage: false },
        monthlyCharge: {
          usageUnit: 'BROKERS',
          usage: 12,
          includedUnits: 10,
          extraUnits: 2,
          basePrice: 199.99,
          extraAmount: 39.98,
          total: 239.97,
        },
      },
      t,
      money,
    })

    expect(fields[3].value).toBe('extraUnitPriceValue:{"unit":"BROKERS","price":"R$ 19.99"}')
    expect(fields[4].value).toBe('R$ 239.97')
  })
})
