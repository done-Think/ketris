import { describe, expect, it } from 'vitest'

import { firstStepWithErrors } from '../../utils/contract-wizard-errors'

describe('firstStepWithErrors', () => {
  it('points to the Partes step when the error is in the renter or guarantor CPF', () => {
    expect(firstStepWithErrors({ tenantCpf: { type: 'custom', message: 'x' } })).toBe(1)
    expect(firstStepWithErrors({ guarantorCpf: { type: 'custom', message: 'x' } })).toBe(1)
  })

  it('points to the first step with an error when several have errors', () => {
    expect(
      firstStepWithErrors({
        endDate: { type: 'custom', message: 'x' },
        tenantCpf: { type: 'custom', message: 'x' },
      }),
    ).toBe(1)
    expect(firstStepWithErrors({ endDate: { type: 'custom', message: 'x' } })).toBe(2)
  })

  it('points to no step when there are no errors', () => {
    expect(firstStepWithErrors({})).toBe(null)
  })
})
