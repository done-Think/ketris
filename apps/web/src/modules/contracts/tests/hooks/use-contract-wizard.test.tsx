import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useContractWizard } from '../../hooks/use-contract-wizard'
import { createContractDefaultValues } from '../../schemas/create-contract-schema'

it('keeps navigation out of the contract data and prevents skipping steps that are not unlocked yet', () => {
  const { result } = renderHook(() => useContractWizard())
  expect(createContractDefaultValues).not.toHaveProperty('activeStepIndex')
  expect(createContractDefaultValues).not.toHaveProperty('maxStepIndex')
  act(() => result.current.select(3))
  expect(result.current.activeStepIndex).toBe(0)
  act(() => result.current.next())
  expect(result.current.activeStepIndex).toBe(1)
  expect(result.current.maxStepIndex).toBe(1)
  act(() => result.current.previous())
  expect(result.current.activeStepIndex).toBe(0)
  act(() => result.current.select(1))
  expect(result.current.activeStepIndex).toBe(1)
  act(() => result.current.select(-1))
  expect(result.current.activeStepIndex).toBe(1)
})

it('limits moving forward and back to the valid wizard indexes', () => {
  const { result } = renderHook(() => useContractWizard())
  act(() => result.current.previous())
  expect(result.current.activeStepIndex).toBe(0)
  for (let index = 0; index < 5; index++) act(() => result.current.next())
  expect(result.current.activeStepIndex).toBe(3)
  expect(result.current.maxStepIndex).toBe(3)
})
