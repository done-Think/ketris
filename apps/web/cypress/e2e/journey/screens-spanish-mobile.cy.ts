import { leaseMonths, seedActiveLease, type ActiveLease } from '../../support/journey-seed'
import { newRun, open, uiLogin } from '../../support/journey-ui'

// The site and the dashboard in Spanish, and the main dashboard screens on a phone. Every screen is
// visited before asserting, so a single run lists every missing translation and every screen wider
// than the phone.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

// next-intl reports a missing translation as a console error with the MISSING_MESSAGE code.
const missingMessages: string[] = []
function watchMissingMessages(win: Cypress.AUTWindow) {
  const original = win.console.error.bind(win.console)
  win.console.error = (...args: unknown[]) => {
    const text = args.map(String).join(' ')
    if (/MISSING_MESSAGE|Could not resolve/.test(text))
      missingMessages.push(`${win.location.pathname}: ${text.slice(0, 200)}`)
    original(...args)
  }
}

// Lists what sticks out past the right edge, to point at the culprit when the page scrolls sideways.
function horizontalOverflow(path: string, problems: string[]) {
  cy.document({ log: false }).then((doc) => {
    const width = doc.documentElement.clientWidth
    if (doc.documentElement.scrollWidth <= width) return
    const culprits = Array.from(doc.body.querySelectorAll<HTMLElement>('*'))
      .filter((element) => {
        const box = element.getBoundingClientRect()
        return box.width > 0 && box.right > width + 1 && box.left < width
      })
      .filter((element) => !element.parentElement?.closest('[data-overflow-culprit]'))
      .slice(0, 3)
      .map((element) => {
        element.setAttribute('data-overflow-culprit', '')
        const label = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? ''
        return `${element.tagName.toLowerCase()} "${label.slice(0, 40)}" até ${Math.round(element.getBoundingClientRect().right)}px`
      })
    problems.push(
      `${path}: largura ${doc.documentElement.scrollWidth}px > ${width}px (${culprits.join('; ')})`,
    )
  })
}

describeIsolated('Espanhol e celular — site e painel', () => {
  const run = newRun()
  let lease: ActiveLease

  before(() => {
    seedActiveLease(run, 'Espanhol').then((created) => {
      lease = created
    })
  })
  after(() => {
    if (lease) cy.task('cleanupJourney', [lease.agency.tenantId], { log: false })
  })
  beforeEach(() => {
    missingMessages.length = 0
    cy.on('window:before:load', watchMissingMessages)
  })

  it('1. visitante em espanhol: busca, anúncio, diretórios e página inexistente', () => {
    cy.viewport(1440, 1000)
    cy.intercept('GET', '**/api/marketplace/properties?*').as('results')
    cy.visit('/es/inmuebles?purpose=rent')
    cy.wait('@results', { timeout: 120000 })
    cy.get('html').should('have.attr', 'lang', 'es-ES')
    cy.visit('/es')
    cy.contains('footer a', /Privacidad/i, { timeout: 60000 }).click()
    cy.location('pathname').should('eq', '/es/privacidad')
    for (const path of ['/es/inmobiliarias', '/es/corredores']) {
      cy.visit(path)
      cy.get('h1, h2', { timeout: 60000 }).first().should('be.visible')
    }
    cy.visit('/es/pagina-que-no-existe', { failOnStatusCode: false })
    cy.contains('404').should('be.visible')
    cy.contains('Página não encontrada.').should('not.exist')
    // A rented property leaves the marketplace in every language.
    cy.request({ url: `/es/inmuebles/${lease.propertyId}`, failOnStatusCode: false })
      .its('status')
      .should('eq', 404)
    cy.then(() => expect(missingMessages, 'traduções faltando').to.deep.eq([]))
  })

  it('2. gestora em espanhol: menu, contrato, cobranças, chamados e equipe traduzidos', () => {
    cy.viewport(1440, 1000)
    uiLogin(lease.agency.email, undefined, 'es')
    cy.location('pathname').should('eq', '/es/dashboard')
    cy.get('nav[aria-label="Navegación principal"]')
      .filter(':visible')
      .within(() => {
        for (const label of ['Mis inmuebles', 'Contratos', 'Cobros', 'Finanzas', 'Mantenimiento'])
          cy.contains('a', new RegExp(`^${label}$`)).should('be.visible')
        cy.contains('a', /^Meus Imóveis$/).should('not.exist')
      })
    open(`/es/dashboard/contracts/${lease.contractId}`, '**/api/contracts/*')
    for (const tab of ['Resumen', 'Pagos', 'Documentos'])
      cy.contains('[role="tab"]', tab).should('be.visible')
    cy.contains('[role="tab"]', 'Pagos').click()
    cy.contains('[role="tab"]', 'Pagos').should('have.attr', 'aria-selected', 'true')
    // Spanish short dates drop the leading zeros and the century (5/12/26).
    cy.contains(/Vence el \d{1,2}\/\d{1,2}\/\d{2,4}/, { timeout: 30000 }).should('be.visible')
    cy.get('a[aria-label^="Ver cobro"]').should('have.length', leaseMonths)
    open('/es/dashboard/finance/charges', '**/api/financial/charges*')
    cy.contains('Tasa de morosidad').should('be.visible')
    open('/es/dashboard/maintenance', '**/api/maintenance/tickets*')
    cy.contains('Solicitudes de mantenimiento').should('be.visible')
    open('/es/dashboard/team', '**/api/team*')
    cy.contains('Equipo de Agentes').should('be.visible')
    open('/es/dashboard/properties', '**/api/properties?*')
    cy.contains(lease.propertyTitle).should('be.visible')
    cy.then(() => expect(missingMessages, 'traduções faltando').to.deep.eq([]))
  })

  it('3. no celular: as telas principais do painel cabem na largura do aparelho', () => {
    cy.viewport('iphone-x')
    uiLogin(lease.agency.email)
    const problems: string[] = []
    const screens: [string, string][] = [
      ['/pt/dashboard', '**/api/**'],
      ['/pt/dashboard/properties', '**/api/properties?*'],
      [`/pt/dashboard/properties/${lease.propertyId}`, '**/api/properties/*'],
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
      ['/pt/dashboard/proposals', '**/api/crm/**'],
      ['/pt/dashboard/public-profile/agency', '**/api/**'],
      ['/pt/dashboard/profile', '**/api/**'],
    ]
    for (const [path, firstRequest] of screens) {
      open(path, firstRequest)
      cy.get('button[aria-label="Abrir navegação"]').filter(':visible').should('have.length', 1)
      // Let late content (charts, tables) settle before measuring.
      cy.get('[role="progressbar"]', { timeout: 30000 }).should('not.exist')
      horizontalOverflow(path, problems)
    }
    cy.then(() => expect(problems, 'telas mais largas que o celular').to.deep.eq([]))
  })
})
