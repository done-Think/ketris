import {
  checkAccessibility,
  describeViolations,
  type A11yViolation,
} from '../../support/journey-a11y'
import { seedActiveLease, type ActiveLease } from '../../support/journey-seed'
import { journeyPassword, newRun, open, uiLogin } from '../../support/journey-ui'

// Automatic accessibility check of each screen: the public site, the sign-in pages and the
// management dashboard, with real data on screen. Problems already reported in Jira are listed
// below and logged; any other violation fails the test.

const knownIssues: { rule: string; pages?: RegExp; card: string }[] = [
  // Theme colours (brand pink, secondary grey, status colours) below 4.5:1.
  { rule: 'color-contrast', card: 'DTK-358' },
  // Search sort, maintenance property filter and the property type select have no name.
  {
    rule: 'aria-input-field-name',
    pages: /^\/pt\/(imoveis|dashboard\/properties\/new|dashboard\/maintenance)/,
    card: 'DTK-359',
  },
]

// Presses Tab until the focused element matches, as someone without a mouse would.
function tabUntil(matches: (element: Element) => boolean, description: string, presses = 40) {
  cy.document({ log: false }).then((doc) => {
    const focused = doc.activeElement
    if (focused && focused !== doc.body && matches(focused)) return
    expect(presses, `${description} alcançável com Tab`).to.be.greaterThan(0)
    cy.press(Cypress.Keyboard.Keys.TAB)
    tabUntil(matches, description, presses - 1)
  })
}

function isKnown(violation: A11yViolation) {
  return knownIssues.some(
    (issue) => issue.rule === violation.rule && (!issue.pages || issue.pages.test(violation.page)),
  )
}

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

describeIsolated('Acessibilidade — verificação automática de cada tela', () => {
  const run = newRun()
  let lease: ActiveLease

  before(() => {
    seedActiveLease(run, 'Acessivel').then((created) => {
      lease = created
    })
  })
  after(() => {
    if (lease) cy.task('cleanupJourney', [lease.agency.tenantId], { log: false })
  })
  beforeEach(() => {
    cy.viewport(1440, 1000)
  })

  function audit(path: string, firstRequest?: string) {
    if (firstRequest) open(path, firstRequest)
    else cy.visit(path)
    cy.get('main, [role="main"], body', { timeout: 60000 }).first().should('be.visible')
    // Wait for the data spinners (not progress steps, which also use role="progressbar").
    cy.get('.MuiCircularProgress-root', { timeout: 30000 }).should('not.exist')
    return checkAccessibility(path).then((violations) => {
      for (const known of violations.filter(isKnown))
        Cypress.log({
          name: 'a11y',
          message: `conhecido: ${known.rule} (${known.count}×) em ${path}`,
        })
      return violations.filter((violation) => !isKnown(violation))
    })
  }

  it('1. site público e telas de acesso', () => {
    const pages: [string, string?][] = [
      ['/pt'],
      ['/pt/imoveis?purpose=rent', '**/api/marketplace/properties?*'],
      ['/pt/imobiliarias'],
      ['/pt/corretores'],
      ['/pt/privacidade'],
      ['/pt/login'],
      ['/pt/register'],
      ['/pt/forgot-password'],
    ]
    const all: A11yViolation[] = []
    for (const [path, request] of pages) audit(path, request).then((v) => all.push(...v))
    cy.then(() => expect(all, describeViolations(all)).to.deep.eq([]))
  })

  it('2. painel da imobiliária', () => {
    uiLogin(lease.agency.email)
    const pages: [string, string][] = [
      ['/pt/dashboard', '**/api/**'],
      ['/pt/dashboard/properties', '**/api/properties?*'],
      [`/pt/dashboard/properties/${lease.propertyId}`, '**/api/properties/*'],
      ['/pt/dashboard/properties/new', '**/api/**'],
      ['/pt/dashboard/contracts', '**/api/contracts?*'],
      [`/pt/dashboard/contracts/${lease.contractId}`, '**/api/contracts/*'],
      ['/pt/dashboard/finance', '**/api/financial/**'],
      ['/pt/dashboard/finance/charges', '**/api/financial/charges*'],
      [`/pt/dashboard/finance/charges/${lease.chargeId}`, '**/api/financial/**'],
      ['/pt/dashboard/agenda', '**/api/agenda/**'],
      ['/pt/dashboard/maintenance', '**/api/maintenance/tickets*'],
      ['/pt/crm', '**/api/crm/**'],
      ['/pt/crm/contacts', '**/api/crm/contacts*'],
      ['/pt/dashboard/leads', '**/api/crm/**'],
      ['/pt/dashboard/team', '**/api/team*'],
      ['/pt/dashboard/profile', '**/api/**'],
    ]
    const all: A11yViolation[] = []
    for (const [path, request] of pages) audit(path, request).then((v) => all.push(...v))
    cy.then(() => expect(all, describeViolations(all)).to.deep.eq([]))
  })
  it('3. só com o teclado: entra pelo login e abre Meus Imóveis pelo menu', () => {
    cy.intercept('GET', '**/api/auth/session').as('keyboardSession')
    cy.visit('/pt/login')
    cy.wait('@keyboardSession')
    tabUntil((element) => element.getAttribute('name') === 'email', 'campo de e-mail')
    cy.focused().type(lease.agency.email)
    tabUntil((element) => element.getAttribute('name') === 'password', 'campo de senha')
    cy.focused().type(`${journeyPassword}{enter}`, { log: false })
    cy.location('pathname', { timeout: 90000 }).should('eq', '/pt/dashboard')
    cy.get('nav[aria-label="Navegação principal"]', { timeout: 60000 }).should('be.visible')
    tabUntil(
      (element) => element.tagName === 'A' && element.textContent?.trim() === 'Meus Imóveis',
      'link Meus Imóveis do menu',
    )
    cy.press(Cypress.Keyboard.Keys.ENTER)
    cy.location('pathname', { timeout: 60000 }).should('eq', '/pt/dashboard/properties')
    cy.contains(lease.propertyTitle, { timeout: 60000 }).should('be.visible')
  })
})
