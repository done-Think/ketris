import { describe, expect, it } from 'vitest'

import type { ApiAgencyOnboarding } from '../../types/agency-onboarding'
import {
  getAgencyOnboardingProgress,
  shouldShowAgencyOnboarding,
} from '../../utils/agency-onboarding'

function onboarding(completed: boolean[], dismissed = false): ApiAgencyOnboarding {
  const keys = ['PUBLISH_PROFILE', 'INVITE_TEAM', 'ADD_PROPERTY', 'CREATE_CONTRACT'] as const

  return { steps: keys.map((key, index) => ({ key, completed: completed[index] })), dismissed }
}

describe('getAgencyOnboardingProgress', () => {
  it('conta os passos concluídos e calcula a porcentagem', () => {
    expect(getAgencyOnboardingProgress(onboarding([true, false, true, false]))).toEqual({
      completed: 2,
      total: 4,
      percentage: 50,
    })
  })

  it('devolve zero sem passos', () => {
    expect(getAgencyOnboardingProgress({ steps: [], dismissed: false })).toEqual({
      completed: 0,
      total: 0,
      percentage: 0,
    })
  })
})

describe('shouldShowAgencyOnboarding', () => {
  it('mostra enquanto falta algum passo', () => {
    expect(shouldShowAgencyOnboarding(onboarding([true, true, true, false]))).toBe(true)
  })

  it('esconde quando todos os passos estão concluídos', () => {
    expect(shouldShowAgencyOnboarding(onboarding([true, true, true, true]))).toBe(false)
  })

  it('esconde quando a imobiliária dispensou', () => {
    expect(shouldShowAgencyOnboarding(onboarding([false, false, false, false], true))).toBe(false)
  })

  it('esconde enquanto os dados não chegaram', () => {
    expect(shouldShowAgencyOnboarding(undefined)).toBe(false)
  })
})
