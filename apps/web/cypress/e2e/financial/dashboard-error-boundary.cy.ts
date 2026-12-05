import type { FinancialFixtureResult } from '../../types/financial-fixtures'

// F-33 / DTK-256: a render error in one module must show the route group fallback inside the
// dashboard shell, keep the menu usable and recover with "Tentar novamente" without a reload.

const password = 'financial-local-e2e-password-123'
let fixture: FinancialFixtureResult | null = null

afterEach(() => {
  if (fixture) cy.task('cleanupFinancialFixtures', fixture.tenantIds)
  fixture = null
})

function signInAsOwner() {
  cy.task<FinancialFixtureResult>('seedFinancialFixtures', {
    suffix: Date.now() + '-' + Math.floor(Math.random() * 10000),
    password,
  }).then((result) => {
    fixture = result
    cy.visit('/pt/login')
    cy.get('input[name="email"]').type(result.ownerEmail)
    cy.get('input[name="password"]').type(password, { log: false })
    cy.get('button')
      .filter(':visible')
      .contains(/^Entrar$/)
      .click()
    cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
  })
}

function menu() {
  return cy.get('nav').filter(':visible').first()
}

describe('Dashboard route error boundary', () => {
  it('keeps the menu when the finance module fails to render and recovers on retry', () => {
    signInAsOwner()
    cy.viewport(1280, 900)

    // A summary the page cannot render (lists replaced by strings) makes the module throw.
    let brokenSummary = true
    cy.intercept('GET', '**/api/financial/summary*', (request) => {
      if (brokenSummary)
        request.reply({ statusCode: 200, body: { monthlySeries: 'invalid', upcomingDues: 'x' } })
    }).as('summary')

    cy.visit('/pt/dashboard/finance')
    cy.wait('@summary')

    cy.get('[role="alert"]')
      .should('contain', 'Algo deu errado.')
      .and('contain', 'Nossa equipe foi notificada.')
    menu().contains('a', 'Financeiro').should('be.visible')
    menu().contains('a', 'Contratos').should('be.visible')

    cy.then(() => {
      brokenSummary = false
    })
    cy.contains('button', 'Tentar novamente').click()
    cy.wait('@summary')
    cy.contains('[role="alert"]', 'Algo deu errado.').should('not.exist')
    cy.contains('Próximos vencimentos').should('be.visible')
    menu().contains('a', 'Financeiro').should('be.visible')
  })

  it('lets the user leave the failed page through the menu', () => {
    signInAsOwner()
    cy.viewport(1280, 900)
    cy.intercept('GET', '**/api/financial/summary*', {
      statusCode: 200,
      body: { monthlySeries: 'invalid', upcomingDues: 'x' },
    }).as('summary')

    cy.visit('/pt/dashboard/finance')
    cy.wait('@summary')
    cy.get('[role="alert"]').should('contain', 'Algo deu errado.')

    menu().contains('a', 'Contratos').click()
    cy.location('pathname').should('eq', '/pt/dashboard/contracts')
    cy.contains('[role="alert"]', 'Algo deu errado.').should('not.exist')
  })
})
