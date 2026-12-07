import { waitForHydration } from '../../support/hydration'
import {
  apiLogin,
  dialog,
  journeyPassword,
  newRun,
  open,
  registerAgency,
  typeUntilKept,
  uiLogin,
  type RegisteredAgency,
} from '../../support/journey-ui'

// The platform team's screens over a real agency: plans, the platform finance, the account detail
// and suspending an account, which must stop its people from signing in until it is reactivated.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

describeIsolated('Telas da plataforma — planos, financeiro e situação das contas', () => {
  const run = newRun()
  const adminEmail = `admin-plataforma-${run}@journey.example.test`
  let agency: RegisteredAgency
  let adminId = ''

  before(() => {
    registerAgency(run, 'Plataforma').then((created) => {
      agency = created
    })
    cy.task<string>(
      'seedPlatformAdmin',
      { email: adminEmail, password: journeyPassword, role: 'ADMIN' },
      { log: false },
    ).then((id) => {
      adminId = id
    })
  })
  after(() => {
    if (agency) cy.task('cleanupJourney', [agency.tenantId], { log: false })
    if (adminId) cy.task('cleanupPlatformAdmin', adminId, { log: false })
  })
  beforeEach(() => {
    cy.viewport(1440, 1000)
    cy.visit('/pt/platform/login')
    waitForHydration('input[name="email"]')
    typeUntilKept('input[name="email"]', adminEmail)
    typeUntilKept('input[name="password"]', journeyPassword)
    cy.get('button[type="submit"]').click()
    cy.location('pathname', { timeout: 60000 }).should('eq', '/pt/platform')
  })

  it('1. edita o preço do plano de imobiliária e o valor volta ao original', () => {
    cy.intercept('PATCH', '**/api/platform/plans/*').as('updatePlan')
    open('/pt/platform/plans', '**/api/platform/plans*')
    cy.contains('h4, h1', 'Planos').should('be.visible')
    cy.get('[aria-label^="Editar plano Imobiliária"]').click()
    dialog()
      .find('input[name="monthlyPrice"]')
      .invoke('val')
      .then((original) => {
        dialog().find('input[name="monthlyPrice"]').clear().type('abc')
        dialog().contains('button', 'Salvar').click()
        dialog().contains('Informe um valor válido').should('be.visible')
        dialog().find('input[name="monthlyPrice"]').clear().type('1234,56')
        dialog().contains('button', 'Salvar').click()
        cy.wait('@updatePlan').its('response.statusCode').should('eq', 200)
        cy.contains('Plano atualizado.').should('exist')
        cy.contains(/1\.234,56/).should('be.visible')
        // Restore the original price so other journeys keep the default plans.
        cy.get('[aria-label^="Editar plano Imobiliária"]').click()
        dialog().find('input[name="monthlyPrice"]').clear().type(String(original))
        dialog().contains('button', 'Salvar').click()
        cy.wait('@updatePlan').its('response.statusCode').should('eq', 200)
        cy.contains(/1\.234,56/).should('not.exist')
      })
  })

  it('2. mostra o financeiro da plataforma com a nova imobiliária', () => {
    open('/pt/platform/finance', '**/api/platform/**')
    for (const kpi of ['MRR', 'Contas pagantes', 'Em teste', 'Churn do mês'])
      cy.contains(kpi).should('be.visible')
    cy.contains('Mensalidades por conta').should('be.visible')
    cy.contains(`Imobiliária Plataforma ${run}`).should('exist')
  })

  it('3. encontra a conta, suspende e a imobiliária deixa de entrar até ser reativada', () => {
    open('/pt/platform/tenants', '**/api/platform/tenants*')
    cy.get('input[placeholder="Buscar por nome ou identificador"]').type(
      `Imobiliária Plataforma ${run}`,
    )
    cy.contains('a, tr, [role="row"]', `Imobiliária Plataforma ${run}`).click()
    cy.location('pathname').should('eq', `/pt/platform/tenants/${agency.tenantId}`)
    cy.contains('Imobiliária').should('be.visible')
    cy.contains(agency.email).should('be.visible')

    const setStatus = (status: string) => {
      cy.intercept('PATCH', '**/api/platform/tenants/*/account').as('updateAccount')
      cy.contains('button', 'Editar conta').click()
      dialog().contains('label', 'Situação').parent().find('[role="combobox"]').click()
      cy.contains('[role="option"]', new RegExp(`^${status}$`)).click()
      dialog().contains('button', 'Salvar').click()
      cy.wait('@updateAccount').its('response.statusCode').should('eq', 200)
      cy.contains(status).should('be.visible')
    }
    setStatus('Suspensa')
    cy.request({
      method: 'POST',
      url: '/api/auth/login',
      body: { email: agency.email, password: journeyPassword },
      failOnStatusCode: false,
    })
      .its('status')
      .should('be.oneOf', [401, 403])
    setStatus('Ativa')
    cy.then(() => apiLogin(agency.email))
    cy.clearAllCookies()
    cy.then(() => uiLogin(agency.email))
    cy.location('pathname').should('eq', '/pt/dashboard')
  })
})
