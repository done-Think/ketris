import type { OnboardingFixtureResult } from '../../types/onboarding-fixtures'

const password = 'onboarding-local-e2e-password-123'
let fixture: OnboardingFixtureResult | null = null

function login(email: string) {
  cy.visit('/pt/login')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button')
    .filter(':visible')
    .contains(/^Entrar$/)
    .click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}

beforeEach(() => {
  cy.viewport(1440, 1000)
  cy.task<OnboardingFixtureResult>('seedOnboardingFixtures', {
    suffix: Date.now() + '-' + Math.floor(Math.random() * 10000),
    password,
  }).then((result) => {
    fixture = result
    login(result.ownerEmail)
  })
})

afterEach(() => {
  if (fixture) cy.task('cleanupOnboardingFixtures', fixture.tenantId)
  fixture = null
})

describe('Primeiros passos da imobiliária', () => {
  it('mostra os passos para a imobiliária nova e some depois de dispensar', () => {
    cy.visit('/pt/dashboard')

    cy.contains('h2', 'Primeiros passos', { timeout: 30000 }).should('be.visible')
    cy.contains('0 de 4 concluídos').should('be.visible')
    cy.contains('a', 'Cadastrar imóvel').should('have.attr', 'href', '/pt/dashboard/properties/new')

    cy.contains('button', 'Dispensar').click()
    cy.contains('h2', 'Primeiros passos').should('not.exist')

    cy.reload()
    cy.contains('h1', 'Dashboard', { timeout: 30000 }).should('be.visible')
    cy.contains('h2', 'Primeiros passos').should('not.exist')
  })
})
