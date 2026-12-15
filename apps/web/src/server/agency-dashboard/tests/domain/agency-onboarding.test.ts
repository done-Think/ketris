import { describe, expect, it } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import {
  agencyOnboardingStepKeys,
  assertCanUseAgencyOnboarding,
  buildAgencyOnboardingSteps,
} from '../../domain/agency-onboarding'

const noProgress = { publishedProfile: false, teamMember: false, property: false, contract: false }

describe('buildAgencyOnboardingSteps', () => {
  it('devolve os quatro passos na ordem fixa, todos pendentes para uma imobiliária nova', () => {
    expect(buildAgencyOnboardingSteps(noProgress)).toEqual([
      { key: 'PUBLISH_PROFILE', completed: false },
      { key: 'INVITE_TEAM', completed: false },
      { key: 'ADD_PROPERTY', completed: false },
      { key: 'CREATE_CONTRACT', completed: false },
    ])
  })

  it.each([
    ['publishedProfile', 'PUBLISH_PROFILE'],
    ['teamMember', 'INVITE_TEAM'],
    ['property', 'ADD_PROPERTY'],
    ['contract', 'CREATE_CONTRACT'],
  ] as const)('marca só o passo ligado a %s', (progressKey, stepKey) => {
    const steps = buildAgencyOnboardingSteps({ ...noProgress, [progressKey]: true })

    expect(steps.filter((step) => step.completed).map((step) => step.key)).toEqual([stepKey])
  })

  it('mantém a ordem dos passos igual à lista exportada', () => {
    expect(buildAgencyOnboardingSteps(noProgress).map((step) => step.key)).toEqual([
      ...agencyOnboardingStepKeys,
    ])
  })
})

describe('assertCanUseAgencyOnboarding', () => {
  it('libera o dono de uma conta de imobiliária', () => {
    expect(() => assertCanUseAgencyOnboarding('OWNER', 'AGENCY')).not.toThrow()
  })

  it.each(['BROKER', 'INDIVIDUAL'] as const)('bloqueia o dono de uma conta %s', (accountType) => {
    expect(() => assertCanUseAgencyOnboarding('OWNER', accountType)).toThrow(ForbiddenError)
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)(
    'bloqueia %s mesmo numa imobiliária',
    (role) => {
      expect(() => assertCanUseAgencyOnboarding(role, 'AGENCY')).toThrow(ForbiddenError)
    },
  )

  it('bloqueia quando o tenant não foi encontrado', () => {
    expect(() => assertCanUseAgencyOnboarding('OWNER', null)).toThrow(ForbiddenError)
  })
})
