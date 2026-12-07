import { waitForHydration } from '../../support/hydration'

describe(
  'Dashboard: sessão inicial do servidor',
  { defaultCommandTimeout: 20000, pageLoadTimeout: 120000, responseTimeout: 120000 },
  () => {
    const unique = Date.now()
    const email = `e2e-initial-session-${unique}@ketris.dev`
    const password = 'Initial-session-E2E-password-123'
    let tenantId: string

    before(() => {
      cy.task('seedAuthUser', {
        email,
        password,
        tenantSlug: `e2e-initial-session-${unique}`,
      }).then((id) => {
        tenantId = id as string
      })
    })

    after(() => {
      if (tenantId) cy.task('cleanupAuthUser', tenantId)
    })

    beforeEach(() => {
      cy.visit('/pt/login')
      waitForHydration('input[name="email"]')
      cy.get('input[name="email"]').type(email)
      cy.get('input[name="password"]').type(password, { log: false })
      cy.contains('button', 'Entrar').click()
      cy.location('pathname', { timeout: 120000 }).should('not.include', '/login')
    })

    it('loads the first properties query without waiting for the session request', () => {
      cy.intercept('GET', '**/api/auth/session').as('session')
      cy.intercept('GET', '**/api/properties?*').as('properties')
      cy.visit('/pt/dashboard/properties')
      cy.wait('@properties', { timeout: 120000 })
      cy.get('@session.all').should('have.length', 0)
    })

    it('does not let the dashboard HTML be cached', () => {
      cy.request('/pt/dashboard/properties')
        .its('headers.cache-control')
        .should('contain', 'no-store')
    })
  },
)
